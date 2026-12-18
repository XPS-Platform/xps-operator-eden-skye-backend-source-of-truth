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