/**
 * Epicenters MCP Server - Public Read-Only
 * Cloudflare Workers with MCP Streamable HTTP transport
 * Serves public data only - no secrets, no Labs data
 */

const REPO_BASE = "https://raw.githubusercontent.com/omarFarooq21/epicenters/main";

// Bounded query limits
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record&lt;string, unknown&gt;;
    required?: string[];
  };
}

const TOOLS: ToolDefinition[] = [
  {
    name: "get_cities",
    description: "Get city publication counts from Epicenters opening data. Returns cities sorted by publication count with coordinates.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Max results (default 20, max 100)" },
        country: { type: "string", description: "Filter by ISO country code (e.g. US, CN, GB)" }
      }
    }
  },
  {
    name: "get_places",
    description: "Get place/location data from Epicenters. Returns geographic place information.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Max results (default 20, max 100)" }
      }
    }
  },
  {
    name: "get_intelligence",
    description: "Get intelligence/radar seed data with time-window metadata. Returns topic signals and coverage dates.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "get_rising_feeds",
    description: "Get RSS feed configurations for rising publishers. Returns domain-feed pairs.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Max results (default 20, max 100)" }
      }
    }
  },
  {
    name: "get_snapshot_meta",
    description: "Get metadata/summary from the main research snapshot. Returns top-level keys and counts only (not full data).",
    inputSchema: {
      type: "object",
      properties: {}
    }
  }
];

// Cache for fetched data with TTL
const cache = new Map&lt;string, { data: unknown; ts: number }&gt;();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function fetchPublicData(path: string): Promise&lt;unknown&gt; {
  const cached = cache.get(path);
  if (cached && Date.now() - cached.ts &lt; CACHE_TTL) {
    return cached.data;
  }
  const url = `${REPO_BASE}/${path}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Failed to fetch ${path}: ${resp.status}`);
  }
  const data = await resp.json();
  cache.set(path, { data, ts: Date.now() });
  return data;
}

function boundedLimit(args: Record&lt;string, unknown&gt;): number {
  const raw = Number(args.limit) || DEFAULT_LIMIT;
  return Math.min(Math.max(1, raw), MAX_LIMIT);
}

function makeResponse(result: unknown, id: number | string) {
  return {
    jsonrpc: "2.0",
    id,
    result
  };
}

function makeError(code: number, message: string, id: number | string | null) {
  return {
    jsonrpc: "2.0",
    id,
    error: { code, message }
  };
}

async function handleToolCall(name: string, args: Record&lt;string, unknown&gt;) {
  switch (name) {
    case "get_cities": {
      const data = await fetchPublicData("public/opening.json") as { anchor: number; cities: [unknown[], number][] };
      let cities = data.cities || [];
      const country = args.country as string | undefined;
      if (country) {
        cities = cities.filter(([place]) => {
          const coords = place as [string, string, number, number];
          return coords[1].toUpperCase() === country.toUpperCase();
        });
      }
      const limit = boundedLimit(args);
      const sliced = cities.slice(0, limit);
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            source: "public/opening.json",
            anchorTimestamp: data.anchor,
            anchorISO: new Date(data.anchor).toISOString(),
            totalCities: cities.length,
            returned: sliced.length,
            limit,
            cities: sliced.map(([place, count]) => {
              const [city, cc, lat, lng] = place as [string, string, number, number];
              return { city, countryCode: cc, lat, lng, publications: count };
            })
          }, null, 2)
        }],
        isError: false
      };
    }
    case "get_places": {
      const data = await fetchPublicData("public/places.json") as unknown[];
      const limit = boundedLimit(args);
      const sliced = Array.isArray(data) ? data.slice(0, limit) : [];
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            source: "public/places.json",
            total: Array.isArray(data) ? data.length : 0,
            returned: sliced.length,
            limit,
            places: sliced
          }, null, 2)
        }],
        isError: false
      };
    }
    case "get_intelligence": {
      const data = await fetchPublicData("public/intelligence-seed.json");
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            source: "public/intelligence-seed.json",
            data
          }, null, 2)
        }],
        isError: false
      };
    }
    case "get_rising_feeds": {
      const data = await fetchPublicData("data/rising-feeds.json") as Array&lt;{ domain: string; feed: string }&gt;;
      const limit = boundedLimit(args);
      const sliced = Array.isArray(data) ? data.slice(0, limit) : [];
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            source: "data/rising-feeds.json",
            total: Array.isArray(data) ? data.length : 0,
            returned: sliced.length,
            limit,
            feeds: sliced
          }, null, 2)
        }],
        isError: false
      };
    }
    case "get_snapshot_meta": {
      const data = await fetchPublicData("public/snapshot.json") as Record&lt;string, unknown&gt;;
      const keys = Object.keys(data);
      const meta: Record&lt;string, unknown&gt; = {};
      for (const key of keys) {
        const val = data[key];
        if (Array.isArray(val)) {
          meta[key] = { type: "array", count: val.length };
        } else if (typeof val === "object" && val !== null) {
          meta[key] = { type: "object", keys: Object.keys(val as object).slice(0, 10) };
        } else {
          meta[key] = { type: typeof val, value: val };
        }
      }
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            source: "public/snapshot.json",
            topLevelKeys: keys,
            summary: meta
          }, null, 2)
        }],
        isError: false
      };
    }
    default:
      return {
        content: [{ type: "text", text: `Unknown tool: ${name}` }],
        isError: true
      };
  }
}

async function handleRequest(request: Request): Promise&lt;Response&gt; {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, mcp-session-id"
  };

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method === "GET") {
    return new Response(JSON.stringify({
      name: "epicenters-mcp",
      version: "1.0.0",
      description: "Public read-only MCP server for Epicenters research data",
      transport: "streamable-http",
      protocolVersion: "2024-11-05",
      tools: TOOLS.map(t => t.name)
    }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify(makeError(-32600, "Method not allowed", null)), {
      status: 405,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  let body: { jsonrpc?: string; id?: number | string; method?: string; params?: Record&lt;string, unknown&gt; };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify(makeError(-32700, "Parse error", null)), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  const { id = null, method, params = {} } = body;

  if (body.jsonrpc !== "2.0") {
    return new Response(JSON.stringify(makeError(-32600, "Invalid Request: must be jsonrpc 2.0", id)), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }

  try {
    switch (method) {
      case "initialize": {
        return new Response(JSON.stringify(makeResponse({
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: { listChanged: false }
          },
          serverInfo: {
            name: "epicenters-mcp",
            version: "1.0.0"
          }
        }, id)), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
      case "notifications/initialized": {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
      case "tools/list": {
        return new Response(JSON.stringify(makeResponse({
          tools: TOOLS
        }, id)), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
      case "tools/call": {
        const toolName = (params as { name?: string }).name;
        const toolArgs = (params as { arguments?: Record&lt;string, unknown&gt; }).arguments || {};
        if (!toolName) {
          return new Response(JSON.stringify(makeError(-32602, "Invalid params: name required", id)), {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders }
          });
        }
        const result = await handleToolCall(toolName, toolArgs);
        return new Response(JSON.stringify(makeResponse(result, id)), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
      case "ping": {
        return new Response(JSON.stringify(makeResponse({}, id)), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
      default: {
        return new Response(JSON.stringify(makeError(-32601, `Method not found: ${method}`, id)), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders }
        });
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error";
    return new Response(JSON.stringify(makeError(-32603, message, id)), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders }
    });
  }
}

export default {
  async fetch(request: Request): Promise&lt;Response&gt; {
    const url = new URL(request.url);
    if (url.pathname === "/mcp" || url.pathname === "/") {
      return handleRequest(request);
    }
    return new Response("Not found", { status: 404 });
  }
};
