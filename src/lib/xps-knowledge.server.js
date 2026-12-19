import { INDEX_VERSION, rankPassages } from "./knowledge-core.js";
import { SOURCE_FOLDERS, CANONICAL_FOLDER, sourceVersion, excludedName } from "./xps-document-sync.server.js";

const ROOTS = SOURCE_FOLDERS.map((folder) => folder.id);
const fail = (code) => Object.assign(new Error(code), { knowledgeCode: code });
const safeId = (value) => typeof value === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(value);

/** Admin-only retrieval. Callers must separately pass the signed, current grant gate. */
export async function searchSavedKnowledge(service, { query, limit = 4 }, { fetchImpl = fetch, now = () => new Date().toISOString() } = {}) {
  // Validate even when no documents exist. Invalid queries cannot trigger provider calls.
  rankPassages(query, [], limit);
  const page = await service.entities.XpsDocument.filter({
    root_id: { $in: ROOTS }, source_status: "active",
  }, { limit: 33 });
  if (page.has_more || page.items.length > 32) throw fail("KNOWLEDGE_CAPACITY_REVIEW_REQUIRED");
  const documents = page.items;
  if (new Set(documents.map((doc) => doc.file_id)).size !== documents.length) throw fail("KNOWLEDGE_DUPLICATE_SOURCE");
  const ready = documents.filter((doc) => doc.snapshot_status === "ready" && doc.knowledge_status === "ready" && safeId(doc.knowledge_index_id));
  const indexes = await Promise.all(ready.map(async (doc) => {
    const index = await service.entities.XpsKnowledgeIndex.get(doc.knowledge_index_id);
    if (index.index_version !== INDEX_VERSION || index.file_id !== doc.file_id ||
        index.version_id !== doc.latest_version_id || index.source_version !== doc.source_version ||
        index.root_id !== doc.root_id || !safeId(index.file_id)) throw fail("KNOWLEDGE_INDEX_MISMATCH");
    return index;
  }));
  const coverage = { catalog_documents: documents.length, indexed_documents: indexes.length,
    pending_documents: documents.filter((doc) => doc.snapshot_status !== "blocked" && (doc.snapshot_status !== "ready" || !["ready", "unsupported"].includes(doc.knowledge_status))).length,
    unsupported_documents: documents.filter((doc) => doc.snapshot_status === "blocked" || doc.knowledge_status === "unsupported").length,
    excluded_stale_matches: 0, verified_sources: 0 };
  const candidates = rankPassages(query, indexes, limit);
  if (!candidates.length) return { status: "no_results", index_version: INDEX_VERSION, retrieved_at: now(), coverage, passages: [] };
  const { accessToken } = await service.connectors.getConnection("googledrive");
  if (!accessToken) throw fail("KNOWLEDGE_SOURCE_AUTH_UNAVAILABLE");
  const signal = AbortSignal.timeout(7000);
  const metadata = async (id) => {
    const url = new URL("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id));
    url.searchParams.set("supportsAllDrives", "true");
    url.searchParams.set("fields", "id,name,mimeType,parents,trashed,version,modifiedTime,md5Checksum,capabilities(canDownload)");
    const response = await fetchImpl(url, { headers: { Authorization: "Bearer " + accessToken }, redirect: "manual", signal });
    if (!response.ok) { await response.body?.cancel(); throw fail("KNOWLEDGE_SOURCE_UNAVAILABLE"); }
    return response.json();
  };
  // A folder moved outside the approved canonical root immediately loses retrieval scope.
  await Promise.all(SOURCE_FOLDERS.map(async (folder) => {
    const current = await metadata(folder.id);
    if (current.trashed || current.mimeType !== "application/vnd.google-apps.folder" ||
        !current.parents?.includes(CANONICAL_FOLDER)) throw fail("KNOWLEDGE_ROOT_SCOPE_CHANGED");
  }));
  const matches = new Map(candidates.map((passage) => [passage.file_id, passage]));
  const valid = new Set();
  await Promise.all([...matches.values()].map(async (passage) => {
    const doc = ready.find((item) => item.file_id === passage.file_id);
    const index = indexes.find((item) => item.file_id === passage.file_id);
    const version = await service.entities.XpsDocumentVersion.get(passage.version_id);
    if (version.file_id !== passage.file_id || version.source_version !== passage.source_version ||
        version.sha256 !== passage.sha256 || version.mime_type !== index.mime_type ||
        !Number.isFinite(Date.parse(version.verified_at || ""))) throw fail("KNOWLEDGE_VERSION_MISMATCH");
    let current;
    try { current = await metadata(passage.file_id); } catch {
      coverage.excluded_stale_matches += 1;
      return;
    }
    if (current.trashed || excludedName(current.name) || !current.parents?.includes(doc.root_id) ||
        current.capabilities?.canDownload !== true || current.mimeType !== index.mime_type ||
        sourceVersion(current) !== passage.source_version) {
      coverage.excluded_stale_matches += 1;
      return;
    }
    valid.add(passage.file_id);
  }));
  signal.throwIfAborted();
  coverage.verified_sources = valid.size;
  const passages = candidates.filter((passage) => valid.has(passage.file_id)).map((passage) => ({
    ...passage,
    source_url: "https://drive.google.com/file/d/" + encodeURIComponent(passage.file_id) + "/view",
    captured_at: indexes.find((index) => index.file_id === passage.file_id).captured_at,
    indexed_at: indexes.find((index) => index.file_id === passage.file_id).indexed_at,
  }));
  return { status: passages.length ? (coverage.excluded_stale_matches ? "partial" : "ready") : "source_unavailable",
    index_version: INDEX_VERSION, retrieved_at: now(), coverage, passages };
}
