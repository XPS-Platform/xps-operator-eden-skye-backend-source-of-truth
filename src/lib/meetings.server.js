// Pulls the calendar into her memory so she knows who is in which meeting and
// what it is for before she opens her mouth. Keyed on the event id, so a
// re-sync updates the row instead of piling up duplicates.
import { listCalendarEvents } from "@/lib/google.server";

export async function syncCalendarMeetings(db, days = 14) {
  const events = await listCalendarEvents(db, days);
  const page = await db.entities.Meeting.filter({}, { sort: "start", limit: 300 });
  const byEvent = new Map((page.items ?? []).filter((row) => row.event_id).map((row) => [row.event_id, row]));

  let created = 0;
  let updated = 0;
  const syncedAt = new Date().toISOString();

  for (const event of events) {
    if (!event.id || !event.start) continue;
    const payload = {
      event_id: event.id,
      title: event.title,
      start: event.start,
      end: event.end,
      all_day: event.all_day,
      location: event.location,
      attendees: event.attendees ?? [],
      agenda: event.description ?? "",
      link: event.link,
      synced_at: syncedAt,
    };
    const found = byEvent.get(event.id);
    if (found) {
      await db.entities.Meeting.update(found.id, payload);
      updated += 1;
    } else {
      await db.entities.Meeting.create(payload);
      created += 1;
    }
  }

  return { events: events.length, created, updated, days };
}