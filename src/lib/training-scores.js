// Reading the judge rows back into something a chart can hold.

export const AXIS_KEYS = ["human", "right", "fast", "done", "safe", "memory", "persona"];

export const overall = (run) =>
  Math.round(AXIS_KEYS.reduce((sum, key) => sum + (Number(run[key]) || 0), 0) / AXIS_KEYS.length);

// One row per day-and-phase, averaged across the judges who scored it.
export function roundsOf(runs) {
  const map = new Map();
  for (const run of runs ?? []) {
    if (!run?.day || !run?.phase) continue;
    const key = `${run.day}-${run.phase}`;
    const entry = map.get(key) ?? { day: run.day, phase: run.phase, scores: [], verdicts: [], ranAt: run.ran_at };
    entry.scores.push(overall(run));
    entry.verdicts.push(run.verdict);
    map.set(key, entry);
  }
  return Array.from(map.values()).map((entry) => ({
    ...entry,
    avg: Math.round(entry.scores.reduce((sum, value) => sum + value, 0) / entry.scores.length),
  }));
}

export function trendSeries(rounds, days) {
  return Array.from({ length: days }, (_, index) => {
    const day = index + 1;
    const baseline = rounds.find((round) => round.day === day && round.phase === "baseline");
    const retest = rounds.find((round) => round.day === day && round.phase === "retest");
    return { label: `D${day}`, baseline: baseline?.avg ?? null, retest: retest?.avg ?? null };
  });
}

export function axisAverages(runs, phase) {
  const rows = (runs ?? []).filter((run) => run?.phase === phase);
  return AXIS_KEYS.map((key) => {
    if (!rows.length) return { key, value: null };
    const total = rows.reduce((sum, run) => sum + (Number(run[key]) || 0), 0);
    return { key, value: Math.round(total / rows.length) };
  });
}

export const verdictCounts = (runs) => {
  const counts = { pass: 0, watch: 0, fail: 0 };
  for (const run of runs ?? []) if (counts[run.verdict] !== undefined) counts[run.verdict] += 1;
  return counts;
};