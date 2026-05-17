import { afterEach, describe, expect, test } from "bun:test";
import { MetaAdLibraryClient } from "../src/client.js";
import { createServer } from "../src/mcp/server.js";
import { ListInputSchema, SearchInputSchema } from "../src/schemas.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("MetaAdLibraryClient", () => {
  test("reports local config without calling upstream", () => {
    const client = new MetaAdLibraryClient({ accessToken: "token", requestTimeoutMs: 1234 });
    expect(client.configStatus()).toMatchObject({
      ok: true,
      source: "meta-ad-library",
      configured: true,
      hasAccessToken: true,
      requestTimeoutMs: 1234,
    });
  });

  test("health skips upstream without an access token", async () => {
    let calls = 0;
    mockFetch(() => {
      calls += 1;
      return jsonResponse({});
    });

    const client = new MetaAdLibraryClient({ accessToken: "" });
    const health = await client.health();

    expect(calls).toBe(0);
    expect(health).toMatchObject({
      ok: true,
      configured: false,
      hasAccessToken: false,
    });
  });

  test("searches ads_archive with keyword filters", async () => {
    const requests: RequestRecord[] = [];
    mockFetch((url, init) => {
      requests.push(recordRequest(url, init));
      return jsonResponse(
        graphEnvelope({
          data: [ad({ ad_archive_id: "100", page_name: "OpenAI", ad_creative_bodies: ["Try this agent tool."] })],
          after: "next",
        }),
      );
    });

    const client = new MetaAdLibraryClient({ accessToken: "token" });
    const result = await client.search({
      query: "agent tools",
      countries: ["US"],
      activeStatus: "ACTIVE",
      adType: "ALL",
      mediaType: "ALL",
      platforms: ["FACEBOOK", "INSTAGRAM"],
      languages: undefined,
      deliveryDateMin: "2026-01-01",
      deliveryDateMax: "2026-05-01",
      cursor: "cursor",
      limit: 1,
    });

    expect(requests[0]).toMatchObject({
      path: "/v23.0/ads_archive",
      authorization: "Bearer token",
      searchTerms: "agent tools",
      adReachedCountries: '["US"]',
      adActiveStatus: "ACTIVE",
      adType: "ALL",
      mediaType: "ALL",
      publisherPlatforms: '["FACEBOOK","INSTAGRAM"]',
      after: "cursor",
      limit: "1",
    });
    expect(result).toMatchObject({
      source: "meta-ad-library",
      query: "agent tools",
      countries: ["US"],
      nextCursor: "next",
      items: [{ id: "ad:100", title: "OpenAI: Example title" }],
    });
  });

  test("lists ads by page ids", async () => {
    const requests: RequestRecord[] = [];
    mockFetch((url, init) => {
      requests.push(recordRequest(url, init));
      return jsonResponse(graphEnvelope({ data: [ad({ ad_archive_id: "200", page_id: "123", page_name: "Anthropic" })] }));
    });

    const client = new MetaAdLibraryClient({ accessToken: "token" });
    const result = await client.list({
      kind: "page-ads",
      pageIds: ["123"],
      countries: ["US", "GB"],
      activeStatus: "ALL",
      adType: "ALL",
      mediaType: "VIDEO",
      platforms: undefined,
      deliveryDateMin: undefined,
      deliveryDateMax: undefined,
      cursor: undefined,
      limit: 10,
    });

    expect(requests[0]).toMatchObject({
      searchPageIds: '["123"]',
      adReachedCountries: '["US","GB"]',
      mediaType: "VIDEO",
    });
    expect(result).toMatchObject({
      sourceKind: "page-ads",
      pageIds: ["123"],
      countries: ["US", "GB"],
      items: [{ id: "ad:200" }],
    });
  });

  test("get returns a clear no-scrape limitation note", async () => {
    let calls = 0;
    mockFetch(() => {
      calls += 1;
      return jsonResponse({});
    });

    const client = new MetaAdLibraryClient({ accessToken: "token" });
    const result = await client.get({ id: "ad:123" });

    expect(calls).toBe(0);
    expect(result).toMatchObject({
      source: "meta-ad-library",
      item: null,
    });
    expect(result.note).toContain("does not provide a reliable official direct lookup");
  });

  test("requires access token for upstream calls", async () => {
    const client = new MetaAdLibraryClient({ accessToken: "" });
    await expect(
      client.search({
        query: "openai",
        countries: ["US"],
        activeStatus: "ACTIVE",
        adType: "ALL",
        mediaType: "ALL",
        platforms: undefined,
        languages: undefined,
        deliveryDateMin: undefined,
        deliveryDateMax: undefined,
        cursor: undefined,
        limit: 1,
      }),
    ).rejects.toThrow("META_AD_LIBRARY_ACCESS_TOKEN is required");
  });

  test("validates transformed filters and date ranges", () => {
    expect(SearchInputSchema.parse({ query: "openai", countries: "us,gb", limit: 1 })).toMatchObject({
      countries: ["US", "GB"],
    });
    expect(() =>
      SearchInputSchema.parse({
        query: "openai",
        countries: "US",
        limit: 1,
        deliveryDateMin: "2026-05-02",
        deliveryDateMax: "2026-05-01",
      }),
    ).toThrow("deliveryDateMax must be later");
    expect(() => ListInputSchema.parse({ pageIds: "abc", countries: "US", limit: 1 })).toThrow("pageIds must be");
  });

  test("creates an MCP server", () => {
    expect(createServer()).toBeDefined();
  });

  test("CLI rejects stray positional args", async () => {
    const proc = Bun.spawn(["bun", "run", "src/cli.ts", "search", "openai"], {
      cwd: import.meta.dir.replace(/\/test$/u, ""),
      stdout: "pipe",
      stderr: "pipe",
      env: { ...Bun.env, META_AD_LIBRARY_ACCESS_TOKEN: "" },
    });

    const [exitCode, stderr] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
    expect(exitCode).toBe(1);
    expect(stderr).toContain("Unexpected positional argument: openai");
  });
});

interface RequestRecord {
  path: string;
  authorization: string | null;
  searchTerms: string | null;
  searchPageIds: string | null;
  adReachedCountries: string | null;
  adActiveStatus: string | null;
  adType: string | null;
  mediaType: string | null;
  publisherPlatforms: string | null;
  after: string | null;
  limit: string | null;
}

function mockFetch(handler: (url: string | URL | Request, init?: RequestInit) => Response | Promise<Response>): void {
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) =>
    Promise.resolve(handler(input, init))) as typeof fetch;
}

function recordRequest(url: string | URL | Request, init?: RequestInit): RequestRecord {
  const parsed = new URL(String(url));
  return {
    path: parsed.pathname,
    authorization: new Headers(init?.headers).get("authorization"),
    searchTerms: parsed.searchParams.get("search_terms"),
    searchPageIds: parsed.searchParams.get("search_page_ids"),
    adReachedCountries: parsed.searchParams.get("ad_reached_countries"),
    adActiveStatus: parsed.searchParams.get("ad_active_status"),
    adType: parsed.searchParams.get("ad_type"),
    mediaType: parsed.searchParams.get("media_type"),
    publisherPlatforms: parsed.searchParams.get("publisher_platforms"),
    after: parsed.searchParams.get("after"),
    limit: parsed.searchParams.get("limit"),
  };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function graphEnvelope(overrides: { data?: Array<Record<string, unknown>>; after?: string } = {}) {
  return {
    data: overrides.data ?? [],
    paging: { cursors: { after: overrides.after } },
  };
}

function ad(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "100",
    ad_archive_id: "100",
    page_id: "123",
    page_name: "Example Page",
    ad_creative_bodies: ["Example body"],
    ad_creative_link_titles: ["Example title"],
    ad_creative_link_descriptions: ["Example description"],
    ad_delivery_start_time: "2026-01-01",
    ad_snapshot_url: "https://www.facebook.com/ads/library/?id=100",
    publisher_platforms: ["FACEBOOK"],
    ...overrides,
  };
}
