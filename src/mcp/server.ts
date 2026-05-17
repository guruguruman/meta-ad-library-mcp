import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod/v4";
import { configTool } from "../tools/config.js";
import { getTool } from "../tools/get.js";
import { healthTool } from "../tools/health.js";
import { listTool } from "../tools/list.js";
import { searchTool } from "../tools/search.js";
import {
  GetInputSchema,
  GetResultSchema,
  ConfigResultSchema,
  HealthResultSchema,
  ListInputSchema,
  ListResultSchema,
  SearchInputSchema,
  SearchResultSchema,
} from "../schemas.js";

export function createServer(): McpServer {
  const server = new McpServer(
    {
      name: "meta-ad-library-mcp",
      version: "0.1.0",
    },
    {
      instructions:
        "Use these tools for read-only access to the official Meta Ad Library API via Graph API ads_archive. META_AD_LIBRARY_ACCESS_TOKEN is required for upstream calls. Do not use for browser scraping, private ads insights, exact spend claims, writes, or bulk collection.",
    },
  );

  server.registerTool(
    "config",
    {
      title: "Meta Ad Library Config",
      description: "Inspect local Meta Ad Library wrapper configuration without calling upstream Meta endpoints.",
      inputSchema: {},
      outputSchema: ConfigResultSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => toToolResult(ConfigResultSchema, await configTool({})),
  );

  server.registerTool(
    "health",
    {
      title: "Meta Ad Library Health",
      description: "Check whether the Meta Ad Library API is reachable when an access token is configured.",
      inputSchema: {},
      outputSchema: HealthResultSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => toToolResult(HealthResultSchema, await healthTool({})),
  );

  server.registerTool(
    "search",
    {
      title: "Search Meta Ads",
      description: "Search ads through the official Meta Ad Library ads_archive endpoint.",
      inputSchema: SearchInputSchema.shape,
      outputSchema: SearchResultSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (input: z.infer<typeof SearchInputSchema>) =>
      toToolResult(SearchResultSchema, await searchTool(input)),
  );

  server.registerTool(
    "list",
    {
      title: "List Meta Page Ads",
      description: "List ads by Facebook Page id through ads_archive search_page_ids.",
      inputSchema: ListInputSchema.shape,
      outputSchema: ListResultSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (input: z.infer<typeof ListInputSchema>) =>
      toToolResult(ListResultSchema, await listTool(input)),
  );

  server.registerTool(
    "get",
    {
      title: "Get Meta Ad Limitation",
      description: "Explain the official API limitation for direct ad archive id lookup without scraping.",
      inputSchema: GetInputSchema.shape,
      outputSchema: GetResultSchema.shape,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (input: z.infer<typeof GetInputSchema>) =>
      toToolResult(GetResultSchema, await getTool(input)),
  );

  return server;
}

interface OutputSchema {
  parse(output: unknown): Record<string, unknown>;
}

function toToolResult(schema: OutputSchema, output: unknown) {
  const parsed = schema.parse(output);
  return {
    content: [{ type: "text" as const, text: JSON.stringify(parsed, null, 2) }],
    structuredContent: parsed,
  };
}
