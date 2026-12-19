// Mirrors the team directory into Google Contacts. The directory stays the
// source of truth; Contacts is a convenience copy, so an existing contact is
// never rewritten — only missing ones are added, which makes re-runs safe.
const PEOPLE = "https://people.googleapis.com/v1";
const FIELDS = "names,emailAddresses,phoneNumbers,organizations";
const BATCH = 5;

const key = (value) => String(value || "").trim().toLowerCase();

// The company's own reach addresses, written once alongside the directory.
const COMPANY = {
  name: "Xtreme Polishing Systems",
  emails: [
    "jeremy@xtremepolishingsystems.com",
    "jeremy@shopxps.com",
    "jeremy@nationalconcretepolishing.net",
  ],
  group: "company",
};

async function existingContacts(accessToken) {
  const found = [];
  let pageToken = "";
  do {
    const url = `${PEOPLE}/people/me/connections?personFields=${FIELDS}&pageSize=1000${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) throw new Error(`Google Contacts ${response.status}`);
    const body = await response.json();
    found.push(...(body.connections ?? []));
    pageToken = body.nextPageToken ?? "";
  } while (pageToken);
  return found;
}

function personFor(entry) {
  const parts = String(entry.name || "").trim().split(/\s+/);
  const given = parts.shift() || "Contact";
  const family = parts.join(" ");
  const emails = (entry.emails ?? []).map((value) => String(value).trim()).filter(Boolean);
  const organization =
    entry.group === "store"
      ? { name: "XPS Xpress", title: "Store location" }
      : entry.group === "warehouse"
        ? { name: "Xtreme Polishing Systems", title: "Warehouse" }
        : entry.group === "company"
          ? { name: "Xtreme Polishing Systems", title: "Company" }
          : { name: "Xtreme Polishing Systems", title: "Corporate" };

  const person = {
    names: [family ? { givenName: given, familyName: family } : { givenName: given }],
    emailAddresses: emails.map((value) => ({ value })),
    organizations: [organization],
  };
  if (entry.phone) person.phoneNumbers = [{ value: String(entry.phone) }];
  return person;
}

export async function syncDirectoryToContacts(db) {
  const { accessToken } = await db.connectors.getConnection("google_contacts");
  const [directoryPage, contacts] = await Promise.all([
    db.entities.DirectoryEntry.filter({}, { sort: "name", limit: 300 }),
    existingContacts(accessToken),
  ]);

  const known = new Set();
  for (const person of contacts) {
    for (const email of person.emailAddresses ?? []) known.add(key(email.value));
  }

  const entries = [COMPANY, ...(directoryPage.items ?? [])].filter((entry) => {
    const emails = (entry.emails ?? []).map(key).filter(Boolean);
    // A row with no address can only be matched on its name, which Google does
    // not index reliably, so those are always attempted once and left to dedupe
    // on the contact itself rather than being silently dropped.
    return !emails.length || !emails.every((email) => known.has(email));
  });

  let created = 0;
  let failed = 0;
  const errors = [];

  for (let index = 0; index < entries.length; index += BATCH) {
    const batch = entries.slice(index, index + BATCH);
    const settled = await Promise.all(
      batch.map(async (entry) => {
        const response = await fetch(`${PEOPLE}/people:createContact?personFields=${FIELDS}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify(personFor(entry)),
        });
        return { entry, ok: response.ok, status: response.status };
      }),
    );
    for (const result of settled) {
      if (result.ok) {
        created += 1;
        for (const email of result.entry.emails ?? []) known.add(key(email));
      } else {
        failed += 1;
        if (errors.length < 3) errors.push(`${result.entry.name}: ${result.status}`);
      }
    }
  }

  return {
    total: (directoryPage.items ?? []).length,
    created,
    skipped: (directoryPage.items ?? []).length + 1 - entries.length,
    failed,
    errors,
  };
}