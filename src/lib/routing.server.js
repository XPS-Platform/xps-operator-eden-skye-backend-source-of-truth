// Who a call goes to. Departments ring their own people in rotation; a caller who
// asks for a name goes straight to that person. Nothing here answers a question —
// Eden does that. This only decides when a human takes the call.

export const DEPARTMENTS = [
  { key: "sales", label: "Sales" },
  { key: "estimating", label: "Estimating and bidding" },
  { key: "projects", label: "Project management and install" },
  { key: "warehouse", label: "Warehouse and logistics" },
  { key: "stores", label: "Store operations" },
  { key: "service", label: "Customer service and call centre" },
  { key: "finance", label: "Accounting and collections" },
  { key: "marketing", label: "Marketing" },
  { key: "people", label: "People and training" },
  { key: "systems", label: "IT and systems" },
  { key: "executive", label: "Executive" },
];

export const DEPARTMENT_LABEL = Object.fromEntries(DEPARTMENTS.map((entry) => [entry.key, entry.label]));

// The words people actually say out loud when they want a department.
export const DEPARTMENT_WORDS = {
  sales: ["sales", "salesperson", "sales rep", "quote", "pricing"],
  estimating: ["estimating", "estimator", "bid", "bidding", "takeoff"],
  projects: ["project manager", "install", "installer", "crew", "job site"],
  warehouse: ["warehouse", "shipping", "receiving", "delivery", "will call"],
  stores: ["store", "branch", "counter"],
  service: ["service", "support", "customer service", "help desk", "manager"],
  finance: ["accounting", "billing", "invoice", "accounts payable", "accounts receivable", "finance"],
  marketing: ["marketing", "advertising", "social media"],
  people: ["human resources", "payroll", "hiring"],
  systems: ["tech support", "systems", "computer"],
  executive: ["owner", "corporate", "management"],
};

// Words that mean "stop talking, put a person on".
const TRANSFER_CUES = [
  "speak to",
  "speak with",
  "talk with",
  "talk to a",
  "talk to the",
  "talk to someone",
  "transfer me",
  "transfer this",
  "connect me",
  "real person",
  "a human",
  "representative",
  "a manager",
  "someone else",
];

const normalise = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const lastTen = (value) => String(value ?? "").replace(/\D/g, "").slice(-10);

export const wantsTransfer = (spoken) => {
  const said = ` ${normalise(spoken)} `;
  return TRANSFER_CUES.some((cue) => said.includes(` ${cue}`));
};

const mentions = (said, phrase) => {
  const target = normalise(phrase);
  return Boolean(target) && said.includes(` ${target}`);
};

// A caller asking for Mike Smith by name beats any department match.
function findPerson(entries, said) {
  return (
    entries.find((entry) => {
      const parts = normalise(entry.name).split(" ").filter((part) => part.length > 1);
      return parts.length > 0 && parts.every((part) => said.includes(` ${part}`));
    }) ?? null
  );
}

// The ring, in order: what the owner set, or everyone in the department with a number.
async function ringFor(db, route) {
  const set = (route.targets ?? []).filter((target) => target?.phone);
  if (set.length) return set;
  if (!route.department) return [];
  const page = await db.entities.DirectoryEntry.filter(
    { department: route.department },
    { sort: "name", limit: 200 },
  ).catch(() => ({ items: [] }));
  return (page.items ?? [])
    .filter((entry) => entry.phone)
    .map((entry) => ({ name: entry.name, phone: entry.phone, entry_id: entry.id }));
}

// Round robin: the next caller gets the next person, and the pointer moves.
export async function nextTarget(db, route) {
  const ring = await ringFor(db, route);
  if (!ring.length) return null;
  const index = Math.abs(Number(route.cursor ?? 0)) % ring.length;
  if (ring.length > 1) {
    await db.entities.CallRoute.update(route.id, { cursor: (index + 1) % ring.length }).catch(() => null);
  }
  return { ...ring[index], ring_size: ring.length, position: index + 1 };
}

async function loadRoutes(db) {
  const page = await db.entities.CallRoute.filter({ active: true }, { sort: "priority", limit: 100 });
  return page.items ?? [];
}

// Work out who takes this call. Null means Eden keeps it.
export async function resolveTransfer(db, { to, spoken }) {
  const said = ` ${normalise(spoken)} `;
  const [routes, entries] = await Promise.all([
    loadRoutes(db),
    db.entities.DirectoryEntry.filter({}, { sort: "name", limit: 500 }).catch(() => ({ items: [] })),
  ]);

  const person = findPerson((entries.items ?? []).filter((entry) => entry.phone), said);
  if (person) {
    return { kind: "person", label: person.name, target: { name: person.name, phone: person.phone, entry_id: person.id } };
  }

  for (const route of routes.filter((entry) => entry.kind === "department")) {
    const words = [route.name, ...(route.match_names ?? []), ...(DEPARTMENT_WORDS[route.department] ?? [])];
    if (!words.some((word) => mentions(said, word))) continue;
    const target = await nextTarget(db, route);
    if (target) return { kind: "department", route: route.name, label: DEPARTMENT_LABEL[route.department] ?? route.name, target };
  }

  const called = lastTen(to);
  if (called) {
    const line = routes.find(
      (route) => route.kind === "location" && (route.numbers ?? []).some((number) => lastTen(number) === called),
    );
    if (line) {
      const department = routes.find((route) => route.kind === "department" && route.department === line.department);
      const target = department ? await nextTarget(db, department) : null;
      if (target) return { kind: "location", route: line.name, label: line.name, target };
    }
  }

  return null;
}

// Nobody asked for anyone: the default queue takes it.
export async function defaultTransfer(db) {
  const routes = await loadRoutes(db);
  const route = routes.find((entry) => entry.is_default) ?? routes.find((entry) => entry.kind === "department");
  if (!route) return null;
  const target = await nextTarget(db, route);
  if (!target) return null;
  return { kind: "default", route: route.name, label: DEPARTMENT_LABEL[route.department] ?? route.name, target };
}