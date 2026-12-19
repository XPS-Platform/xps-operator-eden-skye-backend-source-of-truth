// Google Calendar, reached through the app's shared connection.
// Tokens stay on the server; only plain event data leaves this module.
const BASE = "https://www.googleapis.com/calendar/v3/calendars/primary";

async function accessTokenFor(db) {
  const connection = await db.connectors.getConnection("googlecalendar");
  if (!connection?.accessToken) throw new Error("Google Calendar is not connected");
  return connection.accessToken;
}

const headersFor = (accessToken) => ({
  Authorization: `Bearer ${accessToken}`,
  "Content-Type": "application/json",
});

const shape = (event) => ({
  id: event.id,
  title: event.summary ?? "(no title)",
  start: event.start?.dateTime ?? event.start?.date ?? "",
  end: event.end?.dateTime ?? event.end?.date ?? "",
  all_day: Boolean(event.start?.date),
  location: event.location ?? "",
  description: event.description ?? "",
  attendees: (event.attendees ?? []).map((person) => person.email).filter(Boolean),
  link: event.htmlLink ?? "",
});

export async function listCalendarEvents(db, days = 7) {
  const accessToken = await accessTokenFor(db);
  const now = new Date();
  const until = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: until.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "50",
  });
  const response = await fetch(`${BASE}/events?${params.toString()}`, { headers: headersFor(accessToken) });
  if (!response.ok) throw new Error(`Google Calendar ${response.status}`);
  const data = await response.json();
  return (data.items ?? []).map(shape);
}

export async function createCalendarEvent(db, { title, start, end, description, location, attendees }) {
  const accessToken = await accessTokenFor(db);
  const body = { summary: title, start: { dateTime: start }, end: { dateTime: end } };
  if (description) body.description = description;
  if (location) body.location = location;
  if (attendees?.length) body.attendees = attendees.map((email) => ({ email }));

  const response = await fetch(`${BASE}/events`, {
    method: "POST",
    headers: headersFor(accessToken),
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Google Calendar ${response.status}`);
  return shape(await response.json());
}

export async function deleteCalendarEvent(db, id) {
  const accessToken = await accessTokenFor(db);
  const response = await fetch(`${BASE}/events/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: headersFor(accessToken),
  });
  // 410 means it was already gone, which is the outcome that was asked for.
  if (!response.ok && response.status !== 410) throw new Error(`Google Calendar ${response.status}`);
  return { id, deleted: true };
}

// ── Gmail ──────────────────────────────────────────────────────────────────
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

async function gmailToken(db) {
  const connection = await db.connectors.getConnection("gmail");
  if (!connection?.accessToken) throw new Error("Gmail is not connected");
  return connection.accessToken;
}

const gmailHeaders = (accessToken) => ({
  Authorization: `Bearer ${accessToken}`,
  "Content-Type": "application/json",
});

const decodeBase64Url = (value) => {
  const normalised = String(value ?? "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalised.padEnd(normalised.length + ((4 - (normalised.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new TextDecoder().decode(bytes);
};

const encodeBase64Url = (value) => {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const headerOf = (payload, name) =>
  (payload?.headers ?? []).find((header) => header.name.toLowerCase() === name.toLowerCase())?.value ?? "";

function bodyOf(payload) {
  if (!payload) return "";
  if (payload.body?.data) return decodeBase64Url(payload.body.data);
  for (const part of payload.parts ?? []) {
    if (part.mimeType === "text/plain" && part.body?.data) return decodeBase64Url(part.body.data);
  }
  for (const part of payload.parts ?? []) {
    const nested = bodyOf(part);
    if (nested) return nested;
  }
  return "";
}

export async function listEmails(db, { query = "", limit = 10 } = {}) {
  const accessToken = await gmailToken(db);
  const params = new URLSearchParams({ maxResults: String(Math.min(Math.max(limit, 1), 25)) });
  if (query) params.set("q", query);
  const response = await fetch(`${GMAIL}/messages?${params.toString()}`, { headers: gmailHeaders(accessToken) });
  if (!response.ok) throw new Error(`Gmail ${response.status}`);
  const data = await response.json();
  const ids = (data.messages ?? []).map((message) => message.id);

  const emails = await Promise.all(
    ids.map(async (id) => {
      const detail = await fetch(
        `${GMAIL}/messages/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        { headers: gmailHeaders(accessToken) },
      );
      if (!detail.ok) return null;
      const message = await detail.json();
      return {
        id: message.id,
        thread_id: message.threadId,
        from: headerOf(message.payload, "From"),
        subject: headerOf(message.payload, "Subject") || "(no subject)",
        date: headerOf(message.payload, "Date"),
        snippet: message.snippet ?? "",
        unread: (message.labelIds ?? []).includes("UNREAD"),
      };
    }),
  );
  return emails.filter(Boolean);
}

export async function readEmail(db, id) {
  const accessToken = await gmailToken(db);
  const response = await fetch(`${GMAIL}/messages/${encodeURIComponent(id)}?format=full`, {
    headers: gmailHeaders(accessToken),
  });
  if (!response.ok) throw new Error(`Gmail ${response.status}`);
  const message = await response.json();
  return {
    id: message.id,
    thread_id: message.threadId,
    from: headerOf(message.payload, "From"),
    to: headerOf(message.payload, "To"),
    subject: headerOf(message.payload, "Subject") || "(no subject)",
    date: headerOf(message.payload, "Date"),
    body: bodyOf(message.payload).slice(0, 12000),
    labels: message.labelIds ?? [],
  };
}

export async function sendEmail(db, { to, subject, body, cc, bcc }) {
  const accessToken = await gmailToken(db);
  const lines = [
    `To: ${to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
  ];
  if (cc) lines.push(`Cc: ${cc}`);
  if (bcc) lines.push(`Bcc: ${bcc}`);
  const raw = encodeBase64Url(`${lines.join("\r\n")}\r\n\r\n${body}`);

  const response = await fetch(`${GMAIL}/messages/send`, {
    method: "POST",
    headers: gmailHeaders(accessToken),
    body: JSON.stringify({ raw }),
  });
  if (!response.ok) throw new Error(`Gmail ${response.status}`);
  const sent = await response.json();
  return { id: sent.id, thread_id: sent.threadId, to, subject };
}

export async function trashEmail(db, id) {
  const accessToken = await gmailToken(db);
  const response = await fetch(`${GMAIL}/messages/${encodeURIComponent(id)}/trash`, {
    method: "POST",
    headers: gmailHeaders(accessToken),
  });
  if (!response.ok) throw new Error(`Gmail ${response.status}`);
  const trashed = await response.json();
  return { id: trashed.id, trashed: true };
}