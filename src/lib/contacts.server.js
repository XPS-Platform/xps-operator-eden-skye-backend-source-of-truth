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
  const knownNames = new Set();
  // A row with no address is matched on name plus number — never name alone, or
  // five stores all called "Xtreme West" collapse into one contact.
  const nameKey = (name, phone) => `${key(name)}|${key(phone)}`;
  for (const person of contacts) {
    for (const email of person.emailAddresses ?? []) known.add(key(email.value));
    const name = person.names?.[0]?.displayName;
    if (name) knownNames.add(nameKey(name, person.phoneNumbers?.[0]?.value));
  }

  const entries = [COMPANY, ...(directoryPage.items ?? [])].filter((entry) => {
    const emails = (entry.emails ?? []).map(key).filter(Boolean);
    if (!emails.length) return !knownNames.has(nameKey(entry.name, entry.phone));
    return !emails.every((email) => known.has(email));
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
        knownNames.add(key(result.entry.name));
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

// The other direction: a contact the team saved that the directory has never
// seen comes back in — but only from a company domain, so a personal address
// book can never flood the company directory.
const COMPANY_DOMAINS = [
  "xtremepolishingsystems.com",
  "shopxps.com",
  "nationalconcretepolishing.net",
  "xpsxpress.com",
  "coatingsconnection.com",
  "epoxynetwork.com",
];

const isCompany = (email) => COMPANY_DOMAINS.some((domain) => key(email).endsWith(`@${domain}`));

export async function pullContactsIntoDirectory(db) {
  const { accessToken } = await db.connectors.getConnection("google_contacts");
  const [contacts, directoryPage] = await Promise.all([
    existingContacts(accessToken),
    db.entities.DirectoryEntry.filter({}, { sort: "name", limit: 300 }),
  ]);

  const known = new Set();
  for (const entry of directoryPage.items ?? []) {
    for (const email of entry.emails ?? []) known.add(key(email));
  }

  let created = 0;
  for (const person of contacts) {
    const emails = (person.emailAddresses ?? [])
      .map((email) => String(email.value || "").trim())
      .filter((email) => email && isCompany(email));
    if (!emails.length) continue;
    if (emails.some((email) => known.has(key(email)))) continue;

    await db.entities.DirectoryEntry.create({
      name: person.names?.[0]?.displayName || emails[0],
      emails,
      phone: person.phoneNumbers?.[0]?.value || "",
      group: "corporate",
      notes: "Added from Google Contacts",
    });
    created += 1;
    for (const email of emails) known.add(key(email));
  }

  return { contacts: contacts.length, created };
}