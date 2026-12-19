import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

const norm = (value) => String(value || "").trim().toLowerCase();
const page = async (entity, options) => (await entity.filter({}, options)).items ?? [];

// A row with no title written in yet still reads as something a person can scan.
const GROUP_LABEL = {
  corporate: "Corporate team",
  warehouse: "Warehouse",
  store: "Store location",
  contractor: "Contractor",
};

// The directory is the spine: every row carries the login role when the person has
// one, and the meetings they are already on, so she can scan who is who.
export const usePeople = () =>
  useQuery({
    queryKey: ["people"],
    queryFn: async () => {
      const [directory, people, meetings] = await Promise.all([
        page(base44.entities.DirectoryEntry, { sort: "name", limit: 300 }),
        page(base44.entities.Person, { sort: "display_name", limit: 300 }),
        page(base44.entities.Meeting, { sort: "start", limit: 100 }),
      ]);

      const cutoff = Date.now() - 60 * 60 * 1000;
      const upcoming = meetings.filter((meeting) => {
        const start = new Date(meeting.start || "").getTime();
        return Number.isFinite(start) && start >= cutoff;
      });

      const meetingsFor = (emails) =>
        upcoming.filter((meeting) =>
          (meeting.attendees ?? []).some((value) => emails.includes(norm(value))),
        );

      const directoryEmails = new Set();

      const rows = directory.map((entry) => {
        const emails = (entry.emails ?? []).map(norm).filter(Boolean);
        emails.forEach((email) => directoryEmails.add(email));

        const person = people.find((candidate) =>
          (candidate.emails ?? []).some((value) => emails.includes(norm(value))),
        );
        const linked = meetingsFor(emails);

        return {
          id: entry.id,
          name: entry.name,
          role: entry.role || person?.role || GROUP_LABEL[entry.group || "corporate"] || "",
          email: emails[0] || "",
          ext: entry.ext || "",
          group: entry.group || "corporate",
          meetingCount: linked.length,
          meetings: linked.slice(0, 3).map((meeting) => ({ id: meeting.id, title: meeting.title })),
        };
      });

      // People with a login but no directory row still belong on the list.
      for (const person of people) {
        const emails = (person.emails ?? []).map(norm).filter(Boolean);
        if (!emails.length || emails.some((email) => directoryEmails.has(email))) continue;
        const linked = meetingsFor(emails);
        rows.push({
          id: person.id,
          name: person.display_name,
          role: person.role || "",
          email: emails[0],
          ext: "",
          group: "login only",
          meetingCount: linked.length,
          meetings: linked.slice(0, 3).map((meeting) => ({ id: meeting.id, title: meeting.title })),
        });
      }

      return rows.sort((a, b) => a.name.localeCompare(b.name));
    },
  });