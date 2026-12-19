const norm = (value) => String(value || "").trim().toLowerCase();

// One memory pack, assembled once, read by every surface: the Tavus bridge,
// the LiveKit worker at session start, and the console briefing.
export async function loadMemoryPack(db) {
  const [
    ownerPage,
    companyPage,
    doctrinePage,
    directoryPage,
    meetingPage,
    recommendationPage,
    stepPage,
    modulePage,
    briefingPage,
  ] = await Promise.all([
    db.entities.Memory.filter({}, { sort: "created_date", limit: 50 }),
    db.entities.Tenant.filter({}, { sort: "created_date", limit: 50 }),
    db.entities.Doctrine.filter({}, { sort: "order", limit: 80 }),
    db.entities.DirectoryEntry.filter({}, { sort: "name", limit: 300 }),
    db.entities.Meeting.filter({ start: { $gte: new Date().toISOString() } }, { sort: "start", limit: 8 }),
    db.entities.Recommendation.filter({ status: "open" }, { sort: "-generated_at", limit: 5 }),
    db.entities.WorkflowStep.filter({}, { sort: "order", limit: 300 }),
    db.entities.TrainingModule.filter({ active: true }, { sort: "order", limit: 200 }),
    db.entities.Briefing.filter({}, { sort: "-briefing_date", limit: 4 }),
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
  const persona = sections("persona");
  const social_intelligence = sections("social");

  const lines = ["MEMORY PACK — read this before you speak."];

  // The clock, so she greets by the actual hour instead of "good morning" at midnight.
  const clock = new Date().toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  lines.push(
    "",
    `RIGHT NOW — ${clock} Eastern.`,
    "Greet by the clock once, at the top of the session: morning before noon, afternoon until six, evening after. If it is late, notice it. Never greet twice, and never greet with the wrong hour.",
  );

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

  // The 6am and 8pm briefings land here, so the day's objectives are already in
  // her memory when she speaks — she never has to be told what today is about.
  const briefings = briefingPage.items ?? [];
  const objectives = briefings[0]?.open_items ?? [];
  if (objectives.length) {
    lines.push("", "TODAY'S OBJECTIVES — what you owe them, from your last briefing");
    for (const item of objectives.slice(0, 8)) lines.push(`- ${item}`);
  }
  if (briefings.length) {
    lines.push("", "YOUR LAST BRIEFINGS — build on these, never repeat them");
    for (const entry of briefings.slice(0, 3)) {
      const summary = String(entry.summary || "").slice(0, 220);
      lines.push(`- ${entry.title}${summary ? ` — ${summary}` : ""}`);
    }
  }

  // Her network, one line per company: who runs which step, and how far they may go.
  const steps = stepPage.items ?? [];
  if (steps.length) {
    const byCompany = {};
    for (const step of steps) {
      const name = step.company || "Unassigned";
      byCompany[name] = byCompany[name] ?? [];
      byCompany[name].push(step);
    }
    lines.push("", "YOUR NETWORK — you direct these assistants, you do not do their work");
    for (const [company, list] of Object.entries(byCompany)) {
      const live = list.filter((step) => step.status === "live").length;
      lines.push(`- ${company}: ${list.length} steps, ${live} live`);
      for (const step of list.slice(0, 24)) {
        const state = step.status === "live" ? "" : `, ${step.status || "planned"}`;
        lines.push(`  · ${step.step} — ${step.agent_name} (${step.autonomy || "suggest"}${state})`);
      }
    }
  }

  // Two sessions a day, absorbed passively: the morning module before noon, the
  // evening one after it. No scheduler and no prompt — the clock picks the slot,
  // so a 6am call and an 8pm call never land on the same lesson.
  const modules = modulePage.items ?? [];
  let training = null;
  if (modules.length) {
    const now = new Date();
    const easternHour = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" })).getHours();
    const evening = easternHour >= 12;
    const slot = Math.floor(now.getTime() / 86400000) * 2 + (evening ? 1 : 0);
    // A dated lesson wins over the rotation, so a planned week is actually taught
    // on the day it was planned for.
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    const slotName = evening ? "evening" : "morning";
    const scheduled = modules.find(
      (module) => module.scheduled_for === today && (module.slot ?? "morning") === slotName,
    );
    training = scheduled ?? modules[slot % modules.length];
    lines.push(
      "",
      evening
        ? "TONIGHT'S TRAINING — the 8pm session; let it shape how you work tomorrow"
        : "THIS MORNING'S TRAINING — the 6am session; let it shape today",
      `- ${training.title} (${String(training.track || "").replace(/_/g, " ")}) — from ${training.source || "the standard"}`,
      `  the standard: ${training.standard}`,
    );
    if (training.drill) lines.push(`  today's drill: ${training.drill}`);
  }

  const block = (heading, entries) => {
    if (!entries.length) return;
    lines.push("", heading);
    for (const entry of entries) lines.push(`- ${entry.title}: ${entry.standard}`);
  };

  block("HOW YOU SOUND", persona);
  block("SOCIAL INTELLIGENCE — how you move people", social_intelligence);
  block("COMPANY KNOWLEDGE", company_knowledge);
  block("THE TRADE", industry);
  block("BENCHMARK — the gates every session is scored against", benchmark);
  block("HOW MEMORY WORKS", memory_rules);

  return {
    owners,
    companies,
    company_knowledge,
    industry,
    benchmark,
    memory_rules,
    social_intelligence,
    objectives,
    training,
    rendered: lines.join("\n"),
  };
}