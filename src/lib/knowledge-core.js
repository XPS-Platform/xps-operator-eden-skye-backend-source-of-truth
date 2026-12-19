/**
 * Bounded lexical retrieval over UTF-8 source text. No I/O, model calls, HTML
 * execution, instruction interpretation, authentication, or credential scanning.
 * The host must authorize every source and verify its bytes/hash before indexing.
 */
export const INDEX_VERSION = 'xps-lexical-v1';
export const MAX_INDEX_BYTES = 262144;

const MAX_ROWS = 32;
const MAX_CORPUS_BYTES = MAX_ROWS * MAX_INDEX_BYTES;
const MAX_CHUNKS = 200;
const CHUNK_CHARS = 1600;
const OVERLAP_CHARS = 200;
const MAX_SECTION_CHARS = 160;
const MAX_EXCERPT_CHARS = 1200;
const encoder = new TextEncoder();
const supportedMimes = new Set(['text/plain', 'text/markdown', 'text/csv', 'application/json']);
const stopwords = new Set(('a an and are as at be been being by can could did do does for from ' +
  'had has have how i if in is it its may me my of on or our please she should so than that ' +
  'the their them then there these they this those to us was we were what when where which ' +
  'who why will with would you your').split(' '));

function mimeType(value) {
  if (typeof value !== 'string' || value.length > 128) throw new TypeError('Unsupported knowledge MIME type');
  const parts = value.trim().toLowerCase().split(';').map(part => part.trim());
  if (!supportedMimes.has(parts[0])) throw new TypeError('Unsupported knowledge MIME type');
  for (const part of parts.slice(1)) {
    if (part.startsWith('charset=') && !/^charset=(?:"?utf-?8"?|"?us-ascii"?)$/.test(part)) {
      throw new TypeError('Knowledge text must use UTF-8');
    }
  }
  return parts[0];
}

function safeBoundary(text, position) {
  if (position > 0 && position < text.length) {
    const left = text.charCodeAt(position - 1);
    const right = text.charCodeAt(position);
    if (left >= 0xd800 && left <= 0xdbff && right >= 0xdc00 && right <= 0xdfff) return position - 1;
  }
  return position;
}

function shortText(text, max) {
  return text.slice(0, safeBoundary(text, Math.min(text.length, max)));
}

function markdownSections(text) {
  const result = [];
  let offset = 0;
  let fence = null;
  for (const line of text.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (marker) {
      const run = marker[1];
      if (!fence) fence = { character: run[0], length: run.length };
      else if (run[0] === fence.character && run.length >= fence.length &&
        !line.slice(marker[0].length).trim()) fence = null;
    } else if (!fence) {
      const heading = /^ {0,3}#{1,6}[\t ]+([^\r\n]+)$/.exec(line);
      if (heading) {
        const title = heading[1].replace(/[\t ]+#+[\t ]*$/, '').trim();
        if (title) result.push({ offset, title: shortText(title, MAX_SECTION_CHARS) });
      }
    }
    offset += line.length + 1;
  }
  return result;
}

function chunkEnd(text, start) {
  let end = Math.min(start + CHUNK_CHARS, text.length);
  if (end === text.length) return end;
  // Keep the break near the target so maximum-size ASCII files still fit in
  // at most 200 chunks. Prefer paragraph/line boundaries, then whitespace.
  const minimum = end - 64;
  for (const separator of ['\r\n\r\n', '\n\n', '\n', ' ', '\t']) {
    const found = text.lastIndexOf(separator, end - separator.length);
    if (found >= minimum) {
      end = found + separator.length;
      break;
    }
  }
  return safeBoundary(text, end);
}

/** Decode and slice source text. JSON/CSV remain original text, never commands. */
export function buildTextChunks(bytes, mime) {
  const type = mimeType(mime);
  let view;
  if (bytes instanceof Uint8Array) view = bytes;
  else if (bytes instanceof ArrayBuffer) view = new Uint8Array(bytes);
  else throw new TypeError('Knowledge source must be bytes');
  if (view.byteLength > MAX_INDEX_BYTES) throw new RangeError('Knowledge source exceeds byte limit');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(view); }
  catch { throw new TypeError('Knowledge source is not valid UTF-8'); }
  if (text.includes('\0')) throw new TypeError('Knowledge source contains NUL');
  if (!text.trim()) return [];

  const sections = type === 'text/markdown' ? markdownSections(text) : [];
  const chunks = [];
  let sectionIndex = -1;
  for (let start = 0; start < text.length;) {
    while (sectionIndex + 1 < sections.length && sections[sectionIndex + 1].offset <= start) sectionIndex++;
    const end = chunkEnd(text, start);
    const content = text.slice(start, end).trim();
    if (content) {
      if (chunks.length >= MAX_CHUNKS) throw new RangeError('Knowledge source exceeds chunk limit');
      chunks.push({
        id: `c${chunks.length}`,
        section: sectionIndex < 0 ? 'Document' : sections[sectionIndex].title,
        text: content,
      });
    }
    if (end === text.length) break;
    start = safeBoundary(text, Math.max(start + 1, end - OVERLAP_CHARS));
  }
  return chunks;
}

function terms(text) {
  return (text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter(term => !stopwords.has(term));
}

function requiredString(value, max, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || value.includes('\0')) {
    throw new TypeError(`Invalid knowledge ${field}`);
  }
  return value;
}

function dateString(value, field) {
  const result = requiredString(value, 48, field);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(result) || !Number.isFinite(Date.parse(result))) {
    throw new TypeError(`Invalid knowledge ${field}`);
  }
  return result;
}

function codeOrder(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

function frequencies(text, wanted) {
  const words = terms(text);
  const hits = new Map();
  for (const word of words) if (wanted.has(word)) hits.set(word, (hits.get(word) || 0) + 1);
  return { length: words.length, hits };
}

function excerpt(text, queryTerms) {
  if (text.length <= MAX_EXCERPT_CHARS) return text;
  const maxStart = text.length - MAX_EXCERPT_CHARS;
  const starts = new Set([0, maxStart]);
  const wanted = new Set(queryTerms);
  // Use original token offsets while matching their normalized form. This
  // preserves context for compatibility characters without changing source text.
  for (const match of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    if (terms(match[0]).some(term => wanted.has(term))) {
      starts.add(Math.max(0, Math.min(maxStart, match.index - 200)));
    }
  }
  for (let start = 64; start < maxStart; start += 64) starts.add(start);
  let chosen = 0;
  let bestCoverage = -1;
  for (const start of [...starts].sort((a, b) => a - b)) {
    const windowTerms = new Set(terms(text.slice(start, start + MAX_EXCERPT_CHARS)));
    const coverage = queryTerms.filter(term => windowTerms.has(term)).length;
    if (coverage > bestCoverage) { chosen = start; bestCoverage = coverage; }
  }
  chosen = safeBoundary(text, chosen);
  const end = safeBoundary(text, Math.min(text.length, chosen + MAX_EXCERPT_CHARS));
  return text.slice(chosen, end).trim();
}

/**
 * BM25-like chunk ranking with a modest title boost. Limits are defensive:
 * 32 index rows, 200 chunks per row, and 8 MiB of selected metadata/chunk text.
 * The host must apply its tighter total-byte budget and current-version filter.
 * Unknown row properties are ignored; output is built from an explicit allowlist.
 */
export function rankPassages(query, indexes, limit = 4) {
  if (typeof query !== 'string' || query.length > 240 || query.trim().length < 2) {
    throw new TypeError('Knowledge query must be 2 to 240 characters');
  }
  const queryWords = terms(query.trim());
  if (!queryWords.length || queryWords.length > 20) throw new RangeError('Knowledge query must contain 1 to 20 searchable terms');
  if (!Number.isInteger(limit) || limit < 1 || limit > 4) throw new RangeError('Knowledge result limit must be 1 to 4');
  if (!Array.isArray(indexes)) throw new TypeError('Knowledge indexes must be an array');
  if (indexes.length > MAX_ROWS) throw new RangeError('Knowledge corpus exceeds document limit');

  const wanted = new Set([...new Set(queryWords)].sort(codeOrder));
  const queryTerms = [...wanted];
  const candidates = [];
  const documentKeys = new Set();
  let corpusBytes = 0;
  let totalLength = 0;
  const addBytes = value => {
    corpusBytes += encoder.encode(value).byteLength;
    if (corpusBytes > MAX_CORPUS_BYTES) throw new RangeError('Knowledge corpus exceeds byte limit');
  };

  for (const row of indexes) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new TypeError('Invalid knowledge index');
    const metadata = {
      file_id: requiredString(row.file_id, 200, 'file ID'),
      version_id: requiredString(row.version_id, 200, 'version ID'),
      source_version: requiredString(row.source_version, 256, 'source version'),
      source_modified_at: dateString(row.source_modified_at, 'source timestamp'),
      sha256: requiredString(row.sha256, 64, 'SHA-256'),
      title: requiredString(row.title, 256, 'title'),
    };
    if (!/^[a-fA-F0-9]{64}$/.test(metadata.sha256)) throw new TypeError('Invalid knowledge SHA-256');
    const root = requiredString(row.root_id, 200, 'root ID');
    const type = mimeType(row.mime_type);
    const captured = dateString(row.captured_at, 'capture timestamp');
    const indexed = dateString(row.indexed_at, 'index timestamp');
    for (const value of [...Object.values(metadata), root, type, captured, indexed]) addBytes(value);
    const key = `${metadata.file_id}\0${metadata.version_id}`;
    if (documentKeys.has(key)) throw new TypeError('Duplicate knowledge index');
    documentKeys.add(key);
    if (!Array.isArray(row.chunks)) throw new TypeError('Invalid knowledge chunks');
    if (row.chunks.length > MAX_CHUNKS) throw new RangeError('Knowledge index exceeds chunk limit');
    const chunkIds = new Set();
    const titleHits = frequencies(metadata.title, wanted).hits;

    for (const chunk of row.chunks) {
      if (!chunk || typeof chunk !== 'object' || Array.isArray(chunk)) throw new TypeError('Invalid knowledge chunk');
      const id = requiredString(chunk.id, 16, 'chunk ID');
      if (!/^c(?:0|[1-9]\d{0,2})$/.test(id) || Number(id.slice(1)) >= MAX_CHUNKS || chunkIds.has(id)) {
        throw new TypeError('Invalid or duplicate knowledge chunk ID');
      }
      chunkIds.add(id);
      const section = requiredString(chunk.section, MAX_SECTION_CHARS, 'section');
      const text = requiredString(chunk.text, CHUNK_CHARS, 'chunk text');
      addBytes(id); addBytes(section); addBytes(text);
      const content = frequencies(text, wanted);
      totalLength += content.length;
      candidates.push({ metadata, id, section, text, titleHits, ...content });
    }
  }
  if (!candidates.length) return [];

  const averageLength = Math.max(1, totalLength / candidates.length);
  const df = new Map(queryTerms.map(term => [term, candidates.reduce((n, chunk) =>
    n + (chunk.hits.has(term) || chunk.titleHits.has(term) ? 1 : 0), 0)]));
  const k1 = 1.2;
  const b = 0.75;
  const scored = [];
  for (const candidate of candidates) {
    let score = 0;
    for (const term of queryTerms) {
      const count = candidate.hits.get(term) || 0;
      const titleMatch = candidate.titleHits.has(term) ? 0.2 : 0;
      if (!count && !titleMatch) continue;
      const idf = Math.log(1 + (candidates.length - df.get(term) + 0.5) / (df.get(term) + 0.5));
      const weight = count ? count * (k1 + 1) / (count + k1 *
        (1 - b + b * candidate.length / averageLength)) : 0;
      score += idf * (weight + titleMatch);
    }
    if (score > 0) scored.push({ candidate, score });
  }
  scored.sort((left, right) => right.score - left.score ||
    codeOrder(left.candidate.metadata.file_id, right.candidate.metadata.file_id) ||
    codeOrder(left.candidate.metadata.version_id, right.candidate.metadata.version_id) ||
    codeOrder(left.candidate.id, right.candidate.id));
  return scored.slice(0, limit).map(({ candidate, score }) => ({
    ...candidate.metadata,
    chunk_id: candidate.id,
    section: candidate.section,
    excerpt: excerpt(candidate.text, queryTerms),
    score: Number(score.toFixed(6)),
  }));
}
