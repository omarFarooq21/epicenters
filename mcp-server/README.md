# Epicenters MCP Server

A public read-only MCP (Model Context Protocol) server for the Epicenters open-source research repository.

## Overview

This server exposes Epicenters public data via MCP Streamable HTTP transport, allowing AI agents to query research publication data, city-level publication counts, places, and intelligence signals.

## Data Sources

All data is publicly available in this repository:
- `public/opening.json` - City publication counts with anchor timestamp
- `public/snapshot.json` - Main research snapshot data
- `public/places.json` - Place/location data
- `public/intelligence-seed.json` - Intelligence/radar seed data
- `data/rising-feeds.json` - RSS feed configurations

## Data Schema

### Place
```typescript
type Place = [city: string, countryCode: string, lat: number, lng: number]
```

### opening.json
```json
{
  "anchor": 1797465551000,
  "cities": [[["Beijing","CN",39.9075,116.3972], 6], ...]
}
```

### intelligence-seed.json
```json
{
  "generated": "2026-12-17T21:23:34.004Z",
  "start": "2026-11-19",
  "middle": "2026-12-03",
  "end": "2026-12-16",
  ...
}
```

### rising-feeds.json
```json
[{ "domain": "example.com", "feed": "https://..." }, ...]
```

## Available MCP Tools

| Tool | Description |
|------|-------------|
| `get_cities` | Get city publication counts with bounding query |
| `get_places` | Get place/location data |
| `get_intelligence` | Get intelligence/radar seed data |
| `get_rising_feeds` | Get RSS feed configurations |
| `get_snapshot` | Get research snapshot summary |

## Agent Connection Instructions

### Using the MCP SDK (TypeScript)

```typescript
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const transport = new StreamableHTTPTransport({
  url: "https://your-worker.your-subdomain.workers.dev/mcp"
});

const client = new Client({ name: "my-agent", version: "1.0.0" });
await client.connect(transport);

// List available tools
const tools = await client.listTools();

// Call a tool
const result = await client.callTool({
  name: "get_cities",
  arguments: { limit: 10 }
});
```

### Using curl (JSON-RPC)

```bash
# Initialize
curl -X POST https://your-worker.your-subdomain.workers.dev/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1.0.0"}}}'

# List tools
curl -X POST https://your-worker.your-subdomain.workers.dev/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'

# Call a tool
curl -X POST https://your-worker.your-subdomain.workers.dev/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_cities","arguments":{"limit":5}}}'
```

## Deployment

### Prerequisites
- Cloudflare account (free tier sufficient)
- Node.js >= 18
- npm or yarn

### Deploy

```bash
cd mcp-server
npm install
npx wrangler deploy
```

### Configuration

See `wrangler.toml` for Cloudflare Workers configuration. No secrets required - this server only reads public data from the repository.

## Important Notes

- **No secrets required** - The server reads only public data files
- **No Labs data** - Only publicly available data is exposed
- **Bounded queries** - All queries have result limits to prevent abuse
- **Source timestamps** - All responses include data source timestamps
- **Read-only** - No write operations are supported
- **Public data only** - Serves data from `public/` and `data/` directories

## License

CC BY 4.0 (matching the repository data license)
