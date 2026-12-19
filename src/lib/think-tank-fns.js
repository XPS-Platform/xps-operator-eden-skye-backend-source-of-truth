import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { CITIES } from "@/lib/think-tank-seeds";
import { teamRecords } from "@/lib/think-tank-team";
import { benchRecords } from "@/lib/vision-bench";
import { runThinkTank } from "@/lib/think-tank.server";

const requireAdmin = (context) => {
  if (context.user.role !== "admin") throw new Error("Only an app admin can use the think tank");
};

const cityInfo = Object.fromEntries(CITIES.map((city) => [city.name, city]));

// A modeled hint, not a measurement: fewer page-one competitors with thinner
// review depth reads as more white space.
const whitespace = (businesses, reviews, scans) => {
  const perScan = businesses / Math.max(scans, 1);
  const perBusiness = reviews / Math.max(businesses, 1);
  return Math.max(0, Math.round(100 - ((perScan / 20) * 50 + (Math.min(perBusiness, 200) / 200) * 50)));
};

export const getThinkTank = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const { entities } = context.getBase44();

    const seated = await entities.ThinkTankMember.list({ limit: 100 });
    const seatedSlugs = new Set((seated.items ?? []).map((member) => member.slug));
    const missing = [...teamRecords(), ...benchRecords()].filter((member) => !seatedSlugs.has(member.slug));
    if (missing.length) await entities.ThinkTankMember.bulkCreate(missing);

    const [members, runs, cityRows, queryRows, totalScans, latest] = await Promise.all([
      entities.ThinkTankMember.filter({}, { sort: "order", limit: 60 }),
      entities.ThinkTankRun.filter({}, { sort: "-created_date", limit: 30 }),
      entities.ThinkTankScan.aggregate({ query: {}, groupBy: "city", sum: ["business_count", "review_total"], avg: ["avg_rating"] }),
      entities.ThinkTankScan.aggregate({ query: {}, groupBy: "query_term", sum: ["business_count", "review_total"], avg: ["avg_rating"] }),
      entities.ThinkTankScan.count({}),
      entities.ThinkTankScan.filter({}, { sort: "-scanned_at", limit: 12 }),
    ]);

    const memberSlugs = (members.items ?? []).map((member) => member.slug);
    const briefPage = memberSlugs.length
      ? await entities.PromptPack.filter({ assigned_to: { $in: memberSlugs } }, { limit: 100 })
      : { items: [] };

    const byCity = (cityRows.rows ?? [])
      .map((row) => ({
        city: row.city,
        state: cityInfo[row.city]?.state ?? "",
        region: cityInfo[row.city]?.region ?? "national",
        scans: row.count,
        avgBusinesses: Math.round((row.sum_business_count / row.count) * 10) / 10,
        avgRating: Math.round((row.avg_avg_rating ?? 0) * 100) / 100,
        reviews: row.sum_review_total,
        whitespace: whitespace(row.sum_business_count, row.sum_review_total, row.count),
      }))
      .sort((a, b) => b.whitespace - a.whitespace);

    const byQuery = (queryRows.rows ?? [])
      .map((row) => ({
        term: row.query_term,
        scans: row.count,
        avgBusinesses: Math.round((row.sum_business_count / row.count) * 10) / 10,
        avgRating: Math.round((row.avg_avg_rating ?? 0) * 100) / 100,
      }))
      .sort((a, b) => b.avgBusinesses - a.avgBusinesses);

    return {
      members: members.items ?? [],
      runs: runs.items ?? [],
      byCity,
      byQuery,
      totalScans,
      latest: latest.items ?? [],
      briefs: (briefPage.items ?? []).map((brief) => ({
        id: brief.id,
        prompt_id: brief.prompt_id,
        title: brief.title,
        assigned_to: brief.assigned_to,
      })),
    };
  });

export const runThinkTankNow = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    return runThinkTank(context.getBase44(), "manual");
  });