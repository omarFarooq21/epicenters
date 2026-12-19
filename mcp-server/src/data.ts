import { z } from "zod";

import { assessMomentum, compareMomentum, readEdition, type Edition } from "../../lib/signals.ts";
import { checkAtlas, ranking, type Atlas } from "../../lib/radar.ts";
import { prioritize, type Evidence } from "../../lib/evidence.ts";

const root = "https://raw.githubusercontent.com/omarFarooq21/epicenters/";
type Branch = "main" | "radar-data" | "intelligence-data";
type Path = "lib/journals.json" | "public/opening.json" | "public/places.json" | "public/intelligence-seed.json" |
  "public/intelligence.json" | "data/rising-feeds.json" | "public/snapshot.json" |
  "public/radar.bin" | "public/radar-seed.bin";

// Keep only projected data in a warm isolate. Never share a pending response
// or promise between Cloudflare requests, which have separate I/O contexts.
function source<T>(path: Path, project: (raw: unknown) => T, branch: Branch = "main") {
  let cached: { data: T; fetchedAt: string; expires: number } | undefined;
  return async () => {
    if (!cached || cached.expires <= Date.now()) {
      try {
        const response = await fetch(root + branch + "/" + path, {
          redirect: "manual",
          signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) throw Error("HTTP " + response.status);
        const payload = path.endsWith(".bin")
          ? new Response(response.body!.pipeThrough(new DecompressionStream("gzip")))
          : response;
        const data = project(await payload.json());
        const now = Date.now();
        cached = { data, fetchedAt: new Date(now).toISOString(), expires: now + 300_000 };
      } catch (error) {
        console.warn("Source failed", path, error instanceof Error ? error.name : "Unknown error");
        // Do not leak upstream response bodies, validation data or stack traces.
        throw Error(`Cannot read valid data from ${path}. Please retry later.`);
      }
    }
    return { source: path, branch, sourceUrl: root + branch + "/" + path, fetchedAt: cached.fetchedAt, data: cached.data };
  };
}

const place = z.tuple([
  z.string().min(1).max(200), z.string().regex(/^[A-Z]{2}$/),
  z.number().min(-90).max(90), z.number().min(-180).max(180),
]);
export function coordinates([city, countryCode, lat, lng]: z.infer<typeof place>) {
  return { city, countryCode, lat, lng };
}

const opening = z.object({
  anchor: z.int().positive(),
  cities: z.array(z.tuple([place, z.int().nonnegative()])),
});
export const cities = source("public/opening.json", raw => {
  const { anchor, cities } = opening.parse(raw);
  return {
    anchorTimestamp: anchor,
    anchorISO: new Date(anchor).toISOString(),
    cities: cities.map(([location, publications]) => ({ ...coordinates(location), publications }))
      .sort((a, b) => b.publications - a.publications),
  };
});

const directory = z.object({ locations: z.array(place) });
export const places = source("public/places.json", raw => directory.parse(raw).locations);

// Do not label the bundled edition as a live result when a refresh fails.
function withFallback<T extends { data: { generated: string } }>(latest: () => Promise<T>, seed: () => Promise<T>) {
  return async () => {
    const current = await latest().catch(() => undefined);
    const value = current ?? await seed();
    const delayed = Date.now() - Date.parse(value.data.generated) > 48 * 3600_000;
    return { ...value, fallback: !current, delayed };
  };
}

function summarizeEdition(raw: unknown) {
  const { generated, start, middle, end, signals, failures } = readEdition(raw as Edition);
  return {
    generated, start, middle, end, failureCount: failures.length,
    signals: signals.map(s => ({
      topic: s.topic, tag: s.tag, counts: s.counts, assessment: assessMomentum(s, middle),
    })).sort(compareMomentum),
  };
}
export const intelligence = withFallback(
  source("public/intelligence.json", summarizeEdition, "intelligence-data"),
  source("public/intelligence-seed.json", summarizeEdition),
);

function prepareRadar(raw: unknown) {
  const atlas = raw as Atlas & { generated: string; samples: Record<string, Evidence> };
  checkAtlas(atlas);
  if (!Number.isFinite(Date.parse(atlas.generated)) || !atlas.samples) throw Error();
  const rows = prioritize(ranking(atlas.topics), atlas.samples);
  return { atlas, generated: atlas.generated, rows };
}
export const radar = withFallback(
  source("public/radar.bin", prepareRadar, "radar-data"),
  source("public/radar-seed.bin", prepareRadar),
);

const feeds = z.array(z.object({
  domain: z.string().min(1).max(253),
  feed: z.url({ protocol: /^https$/ }).max(1024),
}));
export const risingFeeds = source("data/rising-feeds.json", raw => feeds.parse(raw));

export const snapshot = source("public/snapshot.json", raw => {
  if (!Array.isArray(raw) || !raw.length) throw Error();
  let oldest = Infinity, newest = -Infinity;
  for (const paper of raw) {
    if (!Number.isSafeInteger(paper?.time) || paper.time <= 0) throw Error();
    oldest = Math.min(oldest, paper.time);
    newest = Math.max(newest, paper.time);
  }
  return {
    total: raw.length,
    oldestRegistrationISO: new Date(oldest).toISOString(),
    newestRegistrationISO: new Date(newest).toISOString(),
  };
});

export const journalCatalogue = source("lib/journals.json", raw => z.object({
  year: z.int(),
  fields: z.record(z.string(), z.string()),
  journals: z.array(z.object({
    id: z.string().regex(/^S\d+$/), name: z.string(), field: z.int(),
    reason: z.enum(["baseline", "specialty", "ranked"]),
    issns: z.array(z.string().regex(/^\d{4}-\d{3}[0-9X]$/)).min(1),
  })).length(1000),
}).parse(raw));
