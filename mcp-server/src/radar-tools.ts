import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { includesTopic, radarMethod, replayRows, backtest, searchTerms, signalLabel, summarizeTrials, topicQuery, type Atlas } from "../../lib/radar.ts";
import { radar } from "./data.ts";
import { annotations, page, paginate, result } from "./responses.ts";

type Row = Awaited<ReturnType<typeof radar>>["data"]["rows"][number];

function describe(row: Row) {
  const r = row.reading;
  return {
    id: row.id, name: row.name, field: row.field, status: signalLabel(r),
    url: "https://preview.epicenterslabs.com/#radar/" + row.id,
    globalRank: row.rank, shortlist: row.shortlist, discovery: row.discovery,
    last30DayLift: row.lastLift, seasonalLift: row.seasonLift,
    current: r.current, previous: r.previous, expected: r.expected,
    growthRatio: r.growth, previousLift: r.previousLift, currentLift: r.shareGrowth,
    noiseUnits: r.eligible ? r.level : null,
    sampleCheck: row.quality?.label ?? "Unchecked",
    sampleSize: row.quality?.size ?? null, arxivOrZenodo: row.quality?.repositoryCount ?? null,
  };
}

function coverage(atlas: Atlas) {
  return {
    asOf: atlas.asOf, period: atlas.windows.at(-1), previousPeriod: atlas.windows.at(-2),
    baselinePeriods: atlas.windows.slice(-5, -1), indexingGapDays: 14,
  };
}

const trials = new WeakMap<Atlas, ReturnType<typeof backtest>>();
export function registerRadar(server: McpServer) {
  server.registerTool("run_radar", {
    description: "Rank eligible topics. Shortlist (default) takes the top 5%, discovery the top 60% for high recall. Sustained requires two elevated quarters. Signals includes spikes. All searches the full index. Lift is relative to pooled field share in the preceding four periods. Ratios are fractions. Check inspect_topic before drawing conclusions.",
    inputSchema: page.extend({
      mode: z.enum(["shortlist", "discovery", "sustained", "signals", "all"]).default("shortlist"),
      query: z.string().trim().min(1).max(100).optional().describe("Topic ID, keywords, or name"),
      field: z.string().trim().min(1).max(100).optional().describe("Exact field name, ignoring case"),
      broadSampleOnly: z.boolean().default(false),
    }), annotations,
  }, async args => {
    const { data: { atlas, generated, rows }, ...source } = await radar();
    const matches = topicQuery(args.query ?? "");
    const filtered = rows.filter(t => {
      if (args.mode !== "all" && !includesTopic(t,args.mode)) return false;
      if (args.field && t.field.toLowerCase() !== args.field.toLowerCase()) return false;
      if (args.broadSampleOnly && t.group !== 0) return false;
      return !args.query || matches(t.id, searchTerms(t, atlas.samples[t.id]?.clusters.map(c => c.label)));
    });
    const { rows: picks, meta } = paginate(filtered, args);
    return result({ ...source, generated, ...coverage(atlas), screened: rows.length, mode: args.mode, has30DayCounts: !!atlas.topics[0].bins, ...meta,
      topics: picks.map(describe) });
  });

  server.registerTool("inspect_topic", {
    description: "Inspect one OpenAlex topic from run_radar. Returns 12 periods, field totals, the growth calculation, sample concentration and DOI links where sampled. Missing samples do not imply zero papers.",
    inputSchema: z.strictObject({
      id: z.string().regex(/^T\d{1,12}$/),
      period: z.enum(["prior", "recent"]).default("recent"),
      limit: z.int().min(1).max(20).default(5),
    }), annotations,
  }, async ({ id, period, limit }) => {
    const { data: { atlas, generated, rows }, ...source } = await radar();
    const topic = rows.find(t => t.id === id);
    if (!topic) throw Error("Unknown topic ID. Use run_radar with mode all to find a topic.");
    const sample = atlas.samples[id];
    const papers = sample?.[period] ?? [];
    return result({ ...source, generated, ...coverage(atlas), ...describe(topic),
      counts30Days: topic.bins ?? null,
      history: atlas.windows.map((dates, i) => ({ dates, works: topic.counts[i], fieldWorks: topic.totals[i] })),
      recentSample: topic.quality ?? null, samplePeriod: period, sampled: sample ? papers.length : null,
      papers: papers.slice(0, limit).map(({ title, doi, date }) => ({ title, doi, date })),
      sourceTopic: "https://openalex.org/" + id,
    });
  });

  server.registerTool("backtest_radar", {
    description: "Replay seven historical cutoffs. Compare sustained growth with all signals and equal-sized raw percentage growth picks. Separately report prospective checks when available.",
    inputSchema: z.strictObject({}), annotations,
  }, async () => {
    const { data: { atlas, generated }, ...source } = await radar();
    const replay = trials.get(atlas) ?? backtest(atlas.topics);
    trials.set(atlas, replay);
    const totals = summarizeTrials(replay);
    const ratio = (hits: number, n: number) => n ? hits / n : null;
    return result({ ...source, generated,
      outcome: "Next 90-day field share at least 20% above the four-period baseline frozen at selection.",
      caveat: "Retrospective, revised OpenAlex data. Topics may recur. Developed on this history. A hit measures field share, not a breakthrough.",
      screens: replayRows(totals), method: radarMethod, has30DayCounts: !!atlas.topics[0].bins,
      totals, sustainedPrecision: ratio(totals.sustainedHeld, totals.sustained),
      sustainedRecall: ratio(totals.sustainedHeld, totals.allHeld),
      rawGrowthPrecision: ratio(totals.rawHeld, totals.sustained),
      allSignalsPrecision: ratio(totals.held, totals.signals),
      trials: replay.map(({ at, ...stats }) => ({ through: atlas.windows[at][1], ...stats })),
      forwardChecks: atlas.monitor ?? null,
    });
  });
}
