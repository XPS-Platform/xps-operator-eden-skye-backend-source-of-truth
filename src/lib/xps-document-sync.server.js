import { createHash, randomUUID } from "node:crypto";
import { INDEX_VERSION, MAX_INDEX_BYTES, buildTextChunks } from "./knowledge-core.js";

// Drive owns the originals. Only these two approved folders are copied.
// Eden Operations has its own existing 15-minute monitor.
export const SYNC_SCOPE = "xps-documents-receipts-v1";
export const CANONICAL_FOLDER = "1TqXx0n-ud2WBJI83GKhuJG84-A5sRpl-";
export const SOURCE_FOLDERS = [
  { id: "1lQPiq5Np8ME68W013JuYhZhqjHAV0nxR", name: "Documents" },
  { id: "1pFn5X4bNQGY4uH3I1Q16OR2UlOBkWuKX", name: "Receipts" },
];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 200;
const MAX_RUN_BYTES = 10 * 1024 * 1024;
const MAX_COPIES = 10;
const MAX_VERIFY = 20;
const DAY = 86400_000;
const WEEK = 7 * DAY;
const FIELDS = "id,name,mimeType,parents,trashed,version,modifiedTime,size,md5Checksum,capabilities(canDownload)";
const GOOGLE_EXPORTS = {
  "application/vnd.google-apps.document": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  "application/vnd.google-apps.spreadsheet": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"],
  "application/vnd.google-apps.presentation": ["application/pdf", ".pdf"],
};
const ALLOWED = new Set([
  "text/plain", "text/markdown", "text/csv", "application/json", "application/pdf",
  "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ...Object.keys(GOOGLE_EXPORTS),
]);
const failure = (code) => Object.assign(new Error(code), { syncCode: code });
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const stamp = () => new Date().toISOString();
export const sourceVersion = (file) => [file.version, file.modifiedTime, file.md5Checksum || ""].join(":");

export function excludedName(name) {
  return typeof name !== "string" || !name || name.startsWith(".") ||
    /(^|[\s_.-])(admin|private|secrets?|credentials?|env)(?=$|[\s_.-])/i.test(name) ||
    /\.(pem|key|p12|pfx|env|kdbx|exe|bat|cmd|ps1)$/i.test(name);
}

export function containsCredential(bytes, mime) {
  if (!mime.startsWith("text/") && mime !== "application/json") return false;
  const text = new TextDecoder().decode(bytes);
  return /-----BEGIN (?:[A-Z ]*PRIVATE KEY)-----/.test(text) ||
    /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}\b/.test(text) ||
    /(?:api[_ -]?secret|host[_ -]?token|private[_ -]?key|access[_ -]?token)\s*["']?\s*[:=]\s*["']?[A-Za-z0-9_-]{32,}/i.test(text);
}

export async function readBounded(response, maxBytes = MAX_BYTES) {
  if (!response.ok) throw failure("DOWNLOAD_HTTP_" + response.status);
  if (Number(response.headers.get("content-length") || 0) > maxBytes) {
    await response.body?.cancel();
    throw failure("FILE_TOO_LARGE");
  }
  const reader = response.body?.getReader();
  if (!reader) throw failure("EMPTY_RESPONSE");
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > maxBytes) throw failure("FILE_TOO_LARGE");
      chunks.push(item.value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

function driveClient(accessToken) {
  return async (path, params = {}) => {
    const url = new URL("https://www.googleapis.com/drive/v3/" + path);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    let response;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      response = await fetch(url, {
        headers: { Authorization: "Bearer " + accessToken },
        signal: AbortSignal.timeout(10_000), redirect: "manual",
      });
      if (response.ok) return response;
      if (attempt === 0 && [429, 500, 502, 503, 504].includes(response.status)) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      await response.body?.cancel();
      throw failure("DRIVE_HTTP_" + response.status);
    }
    throw failure("DRIVE_UNAVAILABLE");
  };
}

async function exactlyOne(entity, query) {
  const page = await entity.filter(query, { limit: 2 });
  if (page.has_more || page.items.length > 1) throw failure("DUPLICATE_RECORD");
  return page.items[0] || null;
}

export async function acquireLease(control, row, runId, now = Date.now()) {
  const result = await control.updateMany(
    { id: row.id, enabled: true, lease_expires_at: { $lte: now } },
    { $set: { lease_owner: runId, lease_expires_at: now + 300_000 } },
  );
  if (result.success !== true || result.has_more !== false || ![0, 1].includes(result.updated)) {
    throw failure("LEASE_RESULT_INVALID");
  }
  return result.updated === 1;
}

async function inventory(drive, guard) {
  const files = [];
  const exclusions = [];
  let inspected = 0;
  let pages = 0;
  for (const folder of SOURCE_FOLDERS) {
    await guard();
    const meta = await (await drive("files/" + folder.id, { fields: FIELDS, supportsAllDrives: true })).json();
    if (meta.trashed || !meta.parents?.includes(CANONICAL_FOLDER) ||
        meta.mimeType !== "application/vnd.google-apps.folder") throw failure("SOURCE_FOLDER_SCOPE_CHANGED");
    let token = "";
    do {
      await guard();
      pages += 1;
      if (pages > 10) throw failure("INVENTORY_PAGE_LIMIT");
      const page = await (await drive("files", {
        q: "'" + folder.id + "' in parents and trashed = false",
        fields: "nextPageToken,incompleteSearch,files(" + FIELDS + ")",
        pageSize: 100, supportsAllDrives: true, includeItemsFromAllDrives: true,
        ...(token ? { pageToken: token } : {}),
      })).json();
      if (page.incompleteSearch) throw failure("INCOMPLETE_DRIVE_SCAN");
      for (const file of page.files || []) {
        inspected += 1;
        if (inspected > MAX_FILES) throw failure("INVENTORY_LIMIT");
        if (excludedName(file.name)) continue;
        if (!file.parents?.includes(folder.id)) throw failure("SOURCE_PARENT_CHANGED");
        // No shortcut following or implicit expansion into another folder.
        if (!ALLOWED.has(file.mimeType)) { exclusions.push({ ...file, rootId: folder.id }); continue; }
        files.push({ ...file, rootId: folder.id });
      }
      if (files.length + exclusions.length > MAX_FILES) throw failure("INVENTORY_LIMIT");
      token = page.nextPageToken || "";
    } while (token);
  }
  return { files, exclusions };
}

async function verifyPrivate(service, version, maxBytes = MAX_BYTES) {
  const { signed_url: signedUrl } = await service.integrations.Core.CreateFileSignedUrl({
    file_uri: version.file_uri, expires_in: 60,
  });
  if (!signedUrl || new URL(signedUrl).protocol !== "https:") throw failure("PRIVATE_URL_INVALID");
  const response = await fetch(signedUrl, { signal: AbortSignal.timeout(10_000), redirect: "manual" });
  const bytes = await readBounded(response, maxBytes);
  if (bytes.byteLength !== version.size_bytes || sha256(bytes) !== version.sha256) throw failure("SNAPSHOT_HASH_MISMATCH");
  return bytes;
}

async function ensureKnowledgeIndex(service, document, version, guard, canCreate = true) {
  if (!["text/plain", "text/markdown", "text/csv", "application/json"].includes(version.mime_type)) {
    return { knowledge_status: "unsupported", knowledge_index_id: "", knowledge_error: "TEXT_EXTRACTION_NOT_AVAILABLE", created: false };
  }
  if (version.size_bytes > MAX_INDEX_BYTES) {
    return { knowledge_status: "unsupported", knowledge_index_id: "", knowledge_error: "TEXT_INDEX_SIZE_LIMIT", created: false };
  }
  let index = await exactlyOne(service.entities.XpsKnowledgeIndex, { version_id: version.id, index_version: INDEX_VERSION });
  let created = false;
  if (!index) {
    if (!canCreate) throw failure("KNOWLEDGE_INDEX_BUDGET_DEFERRED");
    const bytes = await verifyPrivate(service, version, MAX_INDEX_BYTES);
    if (containsCredential(bytes, version.mime_type)) throw failure("SENSITIVE_CONTENT_EXCLUDED");
    let chunks;
    try { chunks = buildTextChunks(bytes, version.mime_type); } catch { throw failure("KNOWLEDGE_TEXT_INVALID"); }
    await guard();
    index = await service.entities.XpsKnowledgeIndex.create({ file_id: document.file_id, version_id: version.id,
      source_version: version.source_version, root_id: document.root_id, title: document.name,
      mime_type: version.mime_type, sha256: version.sha256, source_modified_at: document.source_modified_at,
      captured_at: version.captured_at, indexed_at: stamp(), index_version: INDEX_VERSION, chunks });
    created = true;
  }
  if (!index?.id || index.file_id !== document.file_id || index.source_version !== document.source_version ||
      index.sha256 !== version.sha256 || index.root_id !== document.root_id) throw failure("KNOWLEDGE_INDEX_MISMATCH");
  return { knowledge_status: "ready", knowledge_index_id: index.id, knowledge_error: "", created };
}

export async function runDocumentRefresh(base44, mode = "auto") {
  if (!["auto", "reconcile", "verify"].includes(mode)) throw failure("INVALID_MODE");
  const service = base44.asServiceRole;
  const entities = service.entities;
  const control = await exactlyOne(entities.XpsDocumentSyncControl, { scope: SYNC_SCOPE });
  if (!control || typeof control.id !== "string") throw failure("SYNC_NOT_INITIALIZED");
  if (!control.enabled) return { status: "paused" };
  const runId = randomUUID();
  if (!(await acquireLease(entities.XpsDocumentSyncControl, control, runId))) return { status: "busy" };
  const started = Date.now();
  const dailyDue = mode === "reconcile" || mode === "verify" || started - control.last_full_at >= DAY;
  const weeklyDue = mode === "verify" || started - control.last_integrity_at >= WEEK;
  const report = { run_id: runId, mode, status: "running", started_at: stamp(),
    source_count: 0, snapshots_created: 0, snapshots_verified: 0, pending_count: 0,
    knowledge_indexed: 0, knowledge_ready: 0, knowledge_unsupported: 0, knowledge_pending: 0,
    blocked_count: 0, error_codes: [], attention_codes: [], full_reconciled: false, integrity_verified: false };
  let runRecord;
  let releaseError;
  let stage = "RECEIPT";
  const guard = async () => {
    if (Date.now() - started > 90_000) throw failure("RUN_TIME_BUDGET");
    const lease = await entities.XpsDocumentSyncControl.get(control.id);
    if (lease.lease_owner !== runId || lease.lease_expires_at <= Date.now() || !lease.enabled) throw failure("LEASE_LOST");
  };
  try {
    runRecord = await entities.XpsDocumentSyncRun.create(report);
    stage = "CONNECTOR";
    const { accessToken } = await service.connectors.getConnection("googledrive");
    if (!accessToken) throw failure("DRIVE_CONNECTION_MISSING");
    const drive = driveClient(accessToken);
    stage = "INVENTORY";
    const { files, exclusions } = await inventory(drive, guard);
    report.source_count = files.length + exclusions.length;
    report.blocked_count = exclusions.length;
    const seen = new Set(exclusions.map((file) => file.id));
    if (exclusions.length) report.attention_codes.push("UNSUPPORTED_ITEMS_EXCLUDED");
    for (const file of exclusions) {
      const prior = await exactlyOne(entities.XpsDocument, { file_id: file.id });
      const state = { file_id: file.id, root_id: file.rootId, name: file.name.slice(0, 240),
        mime_type: file.mimeType, source_version: sourceVersion(file), source_status: "active",
        last_seen_at: stamp(), snapshot_status: "blocked", last_error: "UNSUPPORTED_ITEM" };
      await guard();
      if (prior) await entities.XpsDocument.update(prior.id, state);
      else await entities.XpsDocument.create(state);
    }
    let copiedBytes = 0;
    stage = "DOCUMENTS";
    for (const file of files) {
      await guard();
      seen.add(file.id);
      let document = await exactlyOne(entities.XpsDocument, { file_id: file.id });
      const source = { file_id: file.id, root_id: file.rootId, name: file.name.slice(0, 240),
        mime_type: file.mimeType, source_url: "https://drive.google.com/file/d/" + encodeURIComponent(file.id) + "/view",
        source_version: sourceVersion(file), source_modified_at: file.modifiedTime,
        source_size: Number(file.size || 0), source_status: "active", last_seen_at: stamp() };
      await guard();
      if (document) {
        const changed = document.source_version !== source.source_version;
        document = await entities.XpsDocument.update(document.id, { ...source, ...(changed ? { snapshot_status: "pending", knowledge_status: "pending", knowledge_index_id: "" } : {}) });
      } else document = await entities.XpsDocument.create({ ...source, snapshot_status: "pending" });
      try {
        let version = await exactlyOne(entities.XpsDocumentVersion, { file_id: file.id, source_version: source.source_version });
        if (!version) {
          if (file.capabilities?.canDownload !== true) throw failure("DOWNLOAD_NOT_PERMITTED");
          if (Number(file.size || 0) > MAX_BYTES) throw failure("FILE_TOO_LARGE");
          if (report.snapshots_created >= MAX_COPIES) {
            report.pending_count += 1;
            await guard();
            await entities.XpsDocument.update(document.id, { snapshot_status: "pending", last_error: "COPY_BUDGET_DEFERRED" });
            continue;
          }
          const exportInfo = GOOGLE_EXPORTS[file.mimeType];
          const response = exportInfo
            ? await drive("files/" + file.id + "/export", { mimeType: exportInfo[0] })
            : await drive("files/" + file.id, { alt: "media", supportsAllDrives: true });
          const bytes = await readBounded(response);
          if (copiedBytes + bytes.byteLength > MAX_RUN_BYTES) {
            report.pending_count += 1;
            await guard();
            await entities.XpsDocument.update(document.id, { snapshot_status: "pending", last_error: "BYTE_BUDGET_DEFERRED" });
            continue;
          }
          if (containsCredential(bytes, file.mimeType)) throw failure("SENSITIVE_CONTENT_EXCLUDED");
          const after = await (await drive("files/" + file.id, { fields: FIELDS, supportsAllDrives: true })).json();
          if (after.trashed || !after.parents?.includes(file.rootId) || excludedName(after.name) ||
              sourceVersion(after) !== source.source_version || after.mimeType !== file.mimeType) throw failure("SOURCE_CHANGED_DURING_COPY");
          await guard();
          const fileName = (file.name.replace(/[\\/:*?"<>|]/g, "_") + (exportInfo?.[1] || "")).slice(0, 230);
          const mime = exportInfo?.[0] || file.mimeType;
          const { file_uri: fileUri } = await service.integrations.Core.UploadPrivateFile({
            file: new File([bytes], fileName, { type: mime }),
          });
          if (typeof fileUri !== "string" || !fileUri) throw failure("PRIVATE_UPLOAD_UNCONFIRMED");
          await guard();
          version = await entities.XpsDocumentVersion.create({ file_id: file.id,
            source_version: source.source_version, file_name: fileName, mime_type: mime,
            file_uri: fileUri, sha256: sha256(bytes), size_bytes: bytes.byteLength, captured_at: stamp() });
          report.snapshots_created += 1;
          copiedBytes += bytes.byteLength;
        }
        const verifiedAt = Date.parse(version.verified_at || "");
        if (!Number.isFinite(verifiedAt) || (weeklyDue && verifiedAt < started - WEEK)) {
          if (report.snapshots_verified >= MAX_VERIFY) { report.pending_count += 1; continue; }
          await verifyPrivate(service, version);
          await guard();
          await entities.XpsDocumentVersion.update(version.id, { verified_at: stamp() });
          report.snapshots_verified += 1;
        }
        await guard();
        await entities.XpsDocument.update(document.id, { latest_version_id: version.id, snapshot_status: "ready", last_error: "" });
        try {
          const { created, ...knowledge } = await ensureKnowledgeIndex(service, document, version, guard, report.knowledge_indexed < 10);
          await guard();
          await entities.XpsDocument.update(document.id, knowledge);
          report.knowledge_indexed += Number(created);
          if (knowledge.knowledge_status === "ready") report.knowledge_ready += 1;
          else { report.knowledge_unsupported += 1; report.attention_codes.push(knowledge.knowledge_error); }
        } catch (error) {
          if (["LEASE_LOST", "RUN_TIME_BUDGET"].includes(error.syncCode)) throw error;
          const code = error.syncCode || "KNOWLEDGE_INDEX_FAILED";
          report.knowledge_pending += 1; report.attention_codes.push(code);
          await guard();
          await entities.XpsDocument.update(document.id, { knowledge_status: "pending", knowledge_index_id: "", knowledge_error: code });
        }
      } catch (error) {
        const code = error.syncCode || "SNAPSHOT_OPERATION_FAILED";
        if (["LEASE_LOST", "RUN_TIME_BUDGET"].includes(code)) throw error;
        const blocked = ["FILE_TOO_LARGE", "SENSITIVE_CONTENT_EXCLUDED", "DOWNLOAD_NOT_PERMITTED"].includes(code);
        if (blocked) { report.blocked_count += 1; report.attention_codes.push(code); }
        else report.error_codes.push(code);
        await guard();
        await entities.XpsDocument.update(document.id, { snapshot_status: blocked ? "blocked" : "error", last_error: code });
      }
    }
    if (dailyDue) {
      // Only a complete inventory can mark a source missing. Private versions are retained.
      let cursor;
      do {
        await guard();
        const page = await entities.XpsDocument.filter({ root_id: { $in: SOURCE_FOLDERS.map((item) => item.id) }, source_status: "active" },
          { limit: 100, ...(cursor ? { cursor } : {}) });
        for (const item of page.items) {
          if (!seen.has(item.file_id)) {
            await guard();
            await entities.XpsDocument.update(item.id, { source_status: "missing" });
          }
        }
        cursor = page.has_more ? page.next_cursor : null;
      } while (cursor);
      report.full_reconciled = !report.error_codes.length && !report.pending_count && !report.blocked_count;
    }
    report.integrity_verified = weeklyDue && !report.error_codes.length && !report.pending_count && !report.blocked_count;
    report.status = report.error_codes.length ? "failed" : report.pending_count || report.blocked_count || report.knowledge_pending || report.knowledge_unsupported ? "attention" : "completed";
    report.finished_at = stamp();
    await guard();
    await entities.XpsDocumentSyncRun.update(runRecord.id, report);
    const result = await entities.XpsDocumentSyncControl.updateMany(
      { id: control.id, lease_owner: runId, lease_expires_at: { $gt: Date.now() } },
      { $set: { last_run_id: runId, last_status: report.status, last_finished_at: report.finished_at,
        ...(report.full_reconciled ? { last_full_at: Date.now() } : {}),
        ...(report.integrity_verified ? { last_integrity_at: Date.now() } : {}) } });
    if (result.success !== true || result.updated !== 1 || result.has_more !== false) throw failure("LEASE_LOST");
  } catch (error) {
    const safeStatus = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? "HTTP_" + error.status : error?.name === "TypeError" ? "TYPE_ERROR" : "FAILED";
    const code = error.syncCode || "SYNC_" + stage + "_" + safeStatus;
    report.status = "failed"; report.finished_at = stamp(); report.error_codes.push(code);
    if (runRecord) await entities.XpsDocumentSyncRun.update(runRecord.id, report).catch(() => {});
  } finally {
    try {
      const release = await entities.XpsDocumentSyncControl.updateMany(
        { id: control.id, lease_owner: runId }, { $set: { lease_owner: "", lease_expires_at: 0 } });
      if (release.success !== true || ![0, 1].includes(release.updated) || release.has_more !== false) releaseError = failure("LEASE_RELEASE_UNVERIFIED");
    } catch { releaseError = failure("LEASE_RELEASE_UNVERIFIED"); }
  }
  if (releaseError) {
    report.status = "failed"; report.error_codes.push(releaseError.syncCode);
    if (runRecord) await entities.XpsDocumentSyncRun.update(runRecord.id, report).catch(() => {});
    throw releaseError;
  }
  return report;
}
