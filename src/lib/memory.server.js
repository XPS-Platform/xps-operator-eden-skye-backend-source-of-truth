const norm = (value) => String(value || "").trim().toLowerCase();

// One memory pack, assembled once, read by every surface: the Tavus bridge,
// the LiveKit worker at session start, and the console briefing.
export async function loadMemoryPack(db) {
  const [ownerPage, companyPage, doctrinePage, directoryPage, meetingPage, recommendationPage] = await Promise.all([
    db.entities.Memory.filter({}, { sort: "created_date", limit: 50 }),
    db.entities.Tenant.filter({}, { sort: "created_date", limit: 50 }),
    db.entities.Doctrine.filter({}, { sort: "order", limit: 80 }),
    db.entities.DirectoryEntry.filter({}, { sort: "name", limit: 300 }),
    db.entities.Meeting.filter({ start: { $gte: new Date().toISOString() } }, { sort: "start", limit: 8 }),
    db.entities.Recommendation.filter({ status: "open" }, { sort: "-generated_at", limit: 5 }),
  ]);

  const directory = directoryPage.items ?? [];
  const meetings = meetingPage.items ?? [];
  const recommendations = recommendationPage.items ?? [];

  const owners = (ownerPage.items ?? []).map((owner) => ({
    key: owner.owner_key || "",
    name: owner.display_name,
    role: owner.role || "",
    aliases: owner.aliases ?? [],
    preferences: owner.preferences || "",
    never_do: owner.never_do || "",
    notes: owner.notes || "",
    reachable: Boolean((owner.emails ?? []).length || (owner.phones ?? []).length),
  }));

  const companies = (companyPage.items ?? []).map((company) => ({
    name: company.name,
    url: company.url || "",
    status: company.status || "active",
    line_of_business: company.plan || "",
    notes: company.notes || "",
  }));

  // Prefix match, so "Industry knowledge" and "Industry benchmark" both land in the pack.
  const sections = (prefix) =>
    (doctrinePage.items ?? [])
      .filter((entry) => norm(entry.section).startsWith(prefix))
      .map((entry) => ({ title: entry.title, standard: entry.body }));

  const memory_rules = sections("memory");
  const industry = sections("industry");
  const benchmark = sections("benchmark");
  const company_knowledge = sections("company");

  const lines = ["MEMORY PACK — read this before you speak."];

  if (owners.length) {
    lines.push("", "OWNERS (never ask who is speaking)");
    for (const owner of owners) {
      const reach = owner.reachable ? "" : " — no phone or email on file yet";
      lines.push(`- ${owner.name}${owner.role ? `, ${owner.role}` : ""}${reach}`);
      if (owner.aliases.length) lines.push(`  answers to: ${owner.aliases.join(", ")}`);
      if (owner.preferences) lines.push(`  how to serve them: ${owner.preferences}`);
      if (owner.never_do) lines.push(`  never: ${owner.never_do}`);
      if (owner.notes) lines.push(`  context: ${owner.notes}`);
    }
  }

  if (companies.length) {
    lines.push("", "COMPANIES");
    for (const company of companies) {
      lines.push(`- ${company.name}${company.line_of_business ? ` — ${company.line_of_business}` : ""}`);
      if (company.notes) lines.push(`  ${company.notes}`);
    }
  }

  if (directory.length) {
    const count = (group) => directory.filter((entry) => (entry.group || "corporate") === group).length;
    lines.push(
      "",
      "TEAM DIRECTORY",
      `- ${directory.length} people and locations on file: ${count("corporate")} corporate, ${count("warehouse")} warehouse, ${count("store")} store locations.`,
      "  Never guess a colleague's name, extension or number. Call lookup_directory with the name, extension, phone number or city, then read back only the row that was asked for — never the whole list.",
    );
  }

  if (meetings.length) {
    const nameOf = (email) => {
      const found = directory.find((entry) => (entry.emails ?? []).some((value) => norm(value) === norm(email)));
      return found ? found.name : email;
    };
    lines.push("", "UPCOMING MEETINGS — know these before you speak");
    for (const meeting of meetings.slice(0, 5)) {
      const start = String(meeting.start || "");
      const when = /^\d{4}-\d{2}-\d{2}$/.test(start)
        ? `${start} (all day)`
        : start
          ? new Date(start).toLocaleString("en-US", {
              timeZone: "America/New_York",
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })
          : "";
      const who = (meeting.attendees ?? []).map(nameOf).slice(0, 6).join(", ");
      lines.push(`- ${when} — ${meeting.title}${who ? ` · with ${who}` : ""}`);
      const agenda = String(meeting.agenda || "").trim();
      lines.push(agenda ? `  agenda: ${agenda.slice(0, 400)}` : "  agenda: not written on the invite — ask, never invent one");
    }
  }

  if (recommendations.length) {
    lines.push("", "OPEN RECOMMENDATIONS — from the daily audit, raise the ones that fit");
    for (const item of recommendations) lines.push(`- [${item.severity ?? "medium"}] ${item.title}`);
  }

  const block = (heading, entries) => {
    if (!entries.length) return;
    lines.push("", heading);
    for (const entry of entries) lines.push(`- ${entry.title}: ${entry.standard}`);
  };

  block("COMPANY KNOWLEDGE", company_knowledge);
  block("THE TRADE", industry);
  block("BENCHMARK — the gates every session is scored against", benchmark);
  block("HOW MEMORY WORKS", memory_rules);

  return { owners, companies, company_knowledge, industry, benchmark, memory_rules, rendered: lines.join("\n") };
}