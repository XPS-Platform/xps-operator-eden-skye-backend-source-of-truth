/**
 * XPS Operator — Google Workspace bridge (the "execute" leg).
 *
 * SETUP
 * 1. script.google.com -> New project. Paste this whole file into Code.gs.
 * 2. Project Settings -> Script properties -> Add property:
 *      BRIDGE_TOKEN = <the same long random string you give the app>
 * 3. Deploy -> New deployment -> type: Web app.
 *      Execute as:        Me
 *      Who has access:    Anyone
 *    "Anyone" is required for server-to-server calls. The token is the gate.
 * 4. Copy the deployment URL (it ends in /exec) into the app's APPS_SCRIPT_URL secret.
 * 5. Re-deploy a new version after any edit here, or the old code keeps running.
 *
 * Every call is a POST with JSON: { token, action, payload }.
 * Actions: createDoc, createFolder, appendRow.
 */

function doPost(e) {
  const expected = PropertiesService.getScriptProperties().getProperty("BRIDGE_TOKEN");

  let body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return out({ ok: false, error: "bad json" });
  }

  if (!expected || body.token !== expected) return out({ ok: false, error: "unauthorized" });

  const p = body.payload || {};
  try {
    if (body.action === "createDoc") return out(createDoc(p));
    if (body.action === "createFolder") return out(createFolder(p));
    if (body.action === "appendRow") return out(appendRow(p));
    return out({ ok: false, error: "unknown action: " + body.action });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function createDoc(p) {
  const doc = DocumentApp.create(p.title || "Untitled");
  if (p.body) doc.getBody().setText(p.body);
  doc.saveAndClose();
  if (p.folderId) DriveApp.getFileById(doc.getId()).moveTo(DriveApp.getFolderById(p.folderId));
  return { ok: true, id: doc.getId(), url: doc.getUrl() };
}

function createFolder(p) {
  const parent = p.parentId ? DriveApp.getFolderById(p.parentId) : DriveApp.getRootFolder();
  const folder = parent.createFolder(p.name || "Untitled folder");
  return { ok: true, id: folder.getId(), url: folder.getUrl() };
}

function appendRow(p) {
  const book = SpreadsheetApp.openById(p.spreadsheetId);
  const sheet = p.sheet ? book.getSheetByName(p.sheet) : book.getSheets()[0];
  if (!sheet) return { ok: false, error: "no such sheet: " + p.sheet };
  sheet.appendRow(p.values || []);
  return { ok: true, rows: sheet.getLastRow() };
}