import { secrets } from "base44:runtime";
import { CITIES, SCAN_QUERIES } from "@/lib/think-tank-seeds";

// One run reads this many city-by-query combinations, then the next run picks up
// where this one stopped. 320 combinations in the seed list rotate through.
export const BATCH = 24;
const TOTAL = CITIES.length * SCAN_QUERIES.length;
const PARALLEL = 6;

const comboAt = (n) => {
  const i = n % TOTAL;
  return { city: CITIES[Math.floor(i / SCAN_QUERIES.length)], query: SCAN_QUERIES[i % SCAN_QUERIES.length] };
};

const searchPlaces = async (key, query, city) => {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "places.displayName,places.rating,places.userRatingCount,places.websiteUri",
    },
    body: JSON.stringify({ textQuery: `${query.term} in ${city.name}, ${city.state}`, pageSize: 20 }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: body.error?.message ?? `Places ${res.status}` };
  return { ok: true, places: body.places ?? [] };
};

const readScan = (runId, combo, places, when) => {
  const rated = places.filter((place) => typeof place.rating === "number");
  const reviews = places.reduce((sum, place) => sum + (place.userRatingCount ?? 0), 0);
  const top = [...places]
    .sort((a, b) => (b.userRatingCount ?? 0) - (a.userRatingCount ?? 0))
    .slice(0, 5)
    .map((place) => `${place.displayName?.text ?? "Unnamed"} (${place.userRatingCount ?? 0})`)
    .join("; ");
  return {
    run_id: runId,
    query_key: combo.query.key,
    query_term: combo.query.term,
    sector: combo.query.sector,
    city: combo.city.name,
    state: combo.city.state,
    region: combo.city.region,
    business_count: places.length,
    avg_rating: rated.length ? Math.round((rated.reduce((s, p) => s + p.rating, 0) / rated.length) * 100) / 100 : 0,
    review_total: reviews,
    with_website: places.filter((place) => place.websiteUri).length,
    top_businesses: top,
    source: "google_places",
    scanned_at: when,
  };
};

export async function runThinkTank(base44, trigger) {
  const key = secrets.get("MAPS_PLATFORM_API_KEY");
  if (!key) throw new Error("The Maps key is not set");

  const { entities } = base44;
  const started = new Date().toISOString();
  const priorRuns = await entities.ThinkTankRun.count({});
  const cursor = priorRuns * BATCH;
  const run = await entities.ThinkTankRun.create({ status: "running", trigger, cursor_start: cursor, started_at: started });

  const combos = Array.from({ length: BATCH }, (_, offset) => comboAt(cursor + offset));
  const scans = [];
  const errors = [];
  for (let start = 0; start < combos.length; start += PARALLEL) {
    const chunk = combos.slice(start, start + PARALLEL);
    const results = await Promise.all(chunk.map((combo) => searchPlaces(key, combo.query, combo.city)));
    results.forEach((result, index) => {
      if (result.ok) scans.push(readScan(run.id, chunk[index], result.places, new Date().toISOString()));
      else errors.push(result.error);
    });
  }

  if (scans.length) await entities.ThinkTankScan.bulkCreate(scans);

  const found = scans.reduce((sum, scan) => sum + scan.business_count, 0);
  const rated = scans.filter((scan) => scan.avg_rating > 0);
  const status = scans.length === 0 ? "failed" : errors.length ? "partial" : "done";
  const finished = new Date().toISOString();
  const patch = {
    status,
    queries: combos.length,
    queries_ok: scans.length,
    businesses_found: found,
    avg_rating: rated.length ? Math.round((rated.reduce((s, x) => s + x.avg_rating, 0) / rated.length) * 100) / 100 : 0,
    review_total: scans.reduce((sum, scan) => sum + scan.review_total, 0),
    cities: [...new Set(scans.map((scan) => scan.city))].join(", "),
    notes: errors.length ? `${errors.length} searches failed. First error: ${errors[0]}` : "",
    finished_at: finished,
  };
  await entities.ThinkTankRun.update(run.id, patch);
  await entities.ThinkTankMember.updateMany({ status: { $ne: "paused" } }, { $set: { last_active: finished } });
  return { id: run.id, ...patch };
}