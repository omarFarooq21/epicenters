import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { annotations, page, paginate, result } from "./responses.ts";
import { registerRadar } from "./radar-tools.ts";
import { z } from "zod";
import { cities, coordinates, intelligence, places, risingFeeds, snapshot } from "./data.ts";

export const info = { name: "epicenters-mcp", version: "1.0.0" };
const location = page.extend({
  country: z.string().regex(/^[a-zA-Z]{2}$/).toUpperCase().optional().describe("Two-letter country code"),
});
const topicFilter = page.extend({
  topic: z.string().trim().min(1).max(100).optional().describe("Part of a topic name or tag, ignoring case"),
});

export function createServer() {
  const server = new McpServer(info);
  server.registerTool("get_cities", {
    description: "Cities by mapped publication count in the selected-journal opening view. The anchor is a DOI registration time, not live coverage.",
    inputSchema: location, annotations,
  }, async args => {
    const { data: { cities: items, ...anchor }, ...source } = await cities();
    const filtered = args.country ? items.filter(p => p.countryCode === args.country) : items;
    const { rows, meta } = paginate(filtered, args);
    return result({ ...source, ...anchor, ...meta, cities: rows });
  });

  server.registerTool("get_places", {
    description: "Look up coordinates in the Epicenters place directory, in directory order.",
    inputSchema: location, annotations,
  }, async args => {
    const { data, ...source } = await places();
    const filtered = args.country ? data.filter(p => p[1] === args.country) : data;
    const { rows, meta } = paginate(filtered, args);
    return result({ ...source, ...meta, places: rows.map(coordinates) });
  });

  server.registerTool("get_intelligence", {
    description: "Compare research, GitHub and Hacker News momentum with noise and contributor checks. Each pair compares the previous and latest 14-day periods. Null means unavailable.",
    inputSchema: topicFilter, annotations,
  }, async args => {
    const { data: { signals, ...edition }, ...source } = await intelligence();
    const query = args.topic?.toLowerCase();
    const filtered = query ? signals.filter(s =>
      s.topic.toLowerCase().includes(query) || s.tag.toLowerCase().includes(query)) : signals;
    const { rows, meta } = paginate(filtered, args);
    return result({ ...source, ...edition, ...meta, signals: rows });
  });

  server.registerTool("get_rising_feeds", {
    description: "List configured RSS and Atom publisher feeds for Rising now. Does not fetch the feeds.",
    inputSchema: page, annotations,
  }, async args => {
    const { data, ...source } = await risingFeeds();
    const { rows, meta } = paginate(data, args);
    return result({ ...source, ...meta, feeds: rows });
  });

  server.registerTool("get_snapshot_meta", {
    description: "Record count and earliest and latest DOI registrations across the full bundled snapshot.",
    inputSchema: z.strictObject({}), annotations,
  }, async () => {
    const { data, ...source } = await snapshot();
    return result({ ...source, ...data });
  });
  registerRadar(server);
  return server;
}
