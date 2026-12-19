const norm = (value) => String(value || "").trim().toLowerCase();

// One memory pack, assembled once, read by every surface: the Tavus bridge,
// the LiveKit worker at session start, and the console briefing.
export async function loadMemoryPack(db) {
  const [ownerPage, companyPage, doctrinePage] = await Promise.all([
    db.entities.Memory.filter({}, { sort: "created_date", limit: 50 }),
    db.entities.Tenant.filter({}, { sort: "created_date", limit: 50 }),
    db.entities.Doctrine.filter({}, { sort: "order", limit: 80 }),
  ]);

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