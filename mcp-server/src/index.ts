import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer, info } from "./tools.ts";

async function handle(request: Request) {
  const url = new URL(request.url);
  if (url.pathname === "/" && request.method === "GET") {
    return Response.json({ ...info, transport: "streamable-http", endpoint: "/mcp" });
  }
  if (url.pathname !== "/mcp") return new Response("Not found", { status: 404 });

  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin && origin !== "https://preview.epicenterslabs.com") {
    return new Response("Forbidden origin", { status: 403 });
  }
  const headers = new Headers({ Vary: "Origin" });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  if (request.method === "OPTIONS") {
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, MCP-Protocol-Version");
    return new Response(null, { status: 204, headers });
  }
  // Stateless request/response transport. There is no standalone SSE stream
  // or session to delete.
  if (request.method !== "POST") {
    headers.set("Allow", "POST, OPTIONS");
    return new Response("Method not allowed", { status: 405, headers });
  }

  const server = createServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: 16 * 1024,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    headers.forEach((value, name) => response.headers.set(name, value));
    return response;
  } finally {
    await server.close();
  }
}

export default { fetch: handle } satisfies ExportedHandler;
