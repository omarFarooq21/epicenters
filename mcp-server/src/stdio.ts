import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./tools.ts";

// Only protocol messages may be written to stdout.
void createServer().connect(new StdioServerTransport()).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
