import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

export const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const page = z.strictObject({
  limit: z.int().min(1).max(100).default(20),
  offset: z.int().min(0).max(100_000).default(0),
});
export function paginate<T>(items: T[], { limit, offset }: z.infer<typeof page>) {
  const rows = items.slice(offset, offset + limit);
  const next = offset + rows.length;
  return {
    rows,
    meta: {
      total: items.length, returned: rows.length, offset, limit,
      nextOffset: next < items.length ? next : null,
    },
  };
}

export function result(data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data };
}
