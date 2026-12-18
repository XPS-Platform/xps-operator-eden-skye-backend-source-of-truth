import { secrets } from "base44:runtime";

const DOCS = "https://docs.googleapis.com/v1/documents";
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

async function driveToken(base44) {
  const { accessToken } = await base44.asServiceRole.connectors.getConnection("googledrive");
  if (!accessToken) throw new Error("Google Drive is not connected");
  return accessToken;
}

async function google(url, token, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`Google ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

// Creates a real Google Doc and returns its link. With folderId it is filed there.
export async function createDoc(base44, { title, body, folderId }) {
  const token = await driveToken(base44);
  const doc = await google(DOCS, token, { method: "POST", body: JSON.stringify({ title }) });
  if (body) {
    await google(`${DOCS}/${doc.documentId}:batchUpdate`, token, {
      method: "POST",
      body: JSON.stringify({ requests: [{ insertText: { location: { index: 1 }, text: body } }] }),
    });
  }
  const params = new URLSearchParams({ fields: "id,webViewLink" });
  if (folderId) params.set("addParents", folderId);
  const file = await google(`${DRIVE}/${doc.documentId}?${params}`, token, {
    method: "PATCH",
    body: JSON.stringify({}),
  });
  return { id: file.id, url: file.webViewLink };
}

export async function appendSheetRow(base44, { spreadsheetId, range, values }) {
  const token = await driveToken(base44);
  return google(
    `${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW`,
    token,
    { method: "POST", body: JSON.stringify({ values: [values] }) },
  );
}

// The execute leg: runs Apps Script in the owner's own account.
export async function runAppsScript({ action, payload }) {
  const url = secrets.get("APPS_SCRIPT_URL");
  const token = secrets.get("APPS_SCRIPT_TOKEN");
  if (!url || !token) {
    throw new Error("Apps Script is not configured yet: set APPS_SCRIPT_URL and APPS_SCRIPT_TOKEN");
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, action, payload: payload ?? {} }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Apps Script ${res.status}: ${text.slice(0, 300)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Apps Script returned non-JSON: ${text.slice(0, 300)}`);
  }
}