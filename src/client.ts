import { readCredential } from "./credentials.js";
import {
  GraphAdArchiveResponseSchema,
  type ConfigResult,
  type GetInput,
  type GetResult,
  type HealthResult,
  type ListInput,
  type ListResult,
  type MetaAd,
  type SearchInput,
  type SearchResult,
  type SourceItem,
} from "./schemas.js";

const DEFAULT_API_BASE_URL = "https://graph.facebook.com/v23.0/";
const AD_FIELDS = [
  "id",
  "ad_archive_id",
  "ad_creative_bodies",
  "ad_creative_link_captions",
  "ad_creative_link_descriptions",
  "ad_creative_link_titles",
  "ad_delivery_start_time",
  "ad_delivery_stop_time",
  "ad_snapshot_url",
  "bylines",
  "currency",
  "delivery_by_region",
  "demographic_distribution",
  "estimated_audience_size",
  "impressions",
  "languages",
  "page_id",
  "page_name",
  "publisher_platforms",
  "spend",
].join(",");

export interface MetaAdLibraryClientConfig {
  apiBaseUrl?: string;
  accessToken?: string;
  userAgent?: string;
  requestTimeoutMs?: number;
}

interface RequestOptions {
  query?: Record<string, string | number | boolean | undefined>;
}

export class MetaAdLibraryClient {
  readonly source = "meta-ad-library";
  private readonly config: Required<MetaAdLibraryClientConfig>;

  constructor(config: MetaAdLibraryClientConfig = loadConfigFromEnv()) {
    this.config = {
      apiBaseUrl: config.apiBaseUrl ?? DEFAULT_API_BASE_URL,
      accessToken: config.accessToken ?? "",
      userAgent: config.userAgent ?? "meta-ad-library-mcp/0.1.0",
      requestTimeoutMs: config.requestTimeoutMs ?? 15_000,
    };
  }

  async health(): Promise<HealthResult> {
    const checkedAt = new Date().toISOString();
    if (!this.config.accessToken) {
      return {
        ok: true,
        source: this.source,
        configured: false,
        apiBaseUrl: this.config.apiBaseUrl,
        hasApiKey: false,
        hasAccessToken: false,
        checkedAt,
        note: "Set META_AD_LIBRARY_ACCESS_TOKEN to call the official Meta Ad Library API.",
      };
    }

    await this.requestJson("ads_archive", {
      query: {
        fields: "ad_archive_id,page_id,page_name",
        search_terms: "Meta",
        ad_reached_countries: jsonParam(["US"]),
        ad_active_status: "ACTIVE",
        ad_type: "ALL",
        media_type: "ALL",
        limit: 1,
      },
    });

    return {
      ok: true,
      source: this.source,
      configured: true,
      apiBaseUrl: this.config.apiBaseUrl,
      hasApiKey: true,
      hasAccessToken: true,
      checkedAt,
      note: "Connected to Meta Ad Library API. Returned fields vary by country, ad type, permissions, and Meta availability.",
    };
  }

  configStatus(): ConfigResult {
    return {
      ok: true,
      source: this.source,
      configured: Boolean(this.config.accessToken),
      apiBaseUrl: this.config.apiBaseUrl,
      hasApiKey: Boolean(this.config.accessToken),
      hasAccessToken: Boolean(this.config.accessToken),
      requestTimeoutMs: this.config.requestTimeoutMs,
      checkedAt: new Date().toISOString(),
      note: "Uses official Meta Graph API ads_archive only. HTML scraping and UI-only data extraction are out of scope.",
    };
  }

  async search(input: SearchInput): Promise<SearchResult> {
    const response = await this.queryAds({
      search_terms: input.query,
      ad_reached_countries: jsonParam(input.countries),
      ad_active_status: input.activeStatus,
      ad_type: input.adType,
      media_type: input.mediaType,
      publisher_platforms: input.platforms ? jsonParam(input.platforms) : undefined,
      languages: input.languages ? jsonParam(input.languages) : undefined,
      ad_delivery_date_min: input.deliveryDateMin,
      ad_delivery_date_max: input.deliveryDateMax,
      after: input.cursor,
      limit: input.limit,
    });

    return {
      source: this.source,
      query: input.query,
      countries: input.countries,
      items: response.data.map(normalizeAd).filter(isPresent),
      nextCursor: response.paging?.cursors?.after,
      fetchedAt: new Date().toISOString(),
      note: "Official API coverage is limited. Spend/impression ranges are usually available only for political/social issue or region-specific transparency ads.",
    };
  }

  async list(input: ListInput): Promise<ListResult> {
    const response = await this.queryAds({
      search_page_ids: jsonParam(input.pageIds),
      ad_reached_countries: jsonParam(input.countries),
      ad_active_status: input.activeStatus,
      ad_type: input.adType,
      media_type: input.mediaType,
      publisher_platforms: input.platforms ? jsonParam(input.platforms) : undefined,
      ad_delivery_date_min: input.deliveryDateMin,
      ad_delivery_date_max: input.deliveryDateMax,
      after: input.cursor,
      limit: input.limit,
    });

    return {
      source: this.source,
      sourceKind: input.kind,
      pageIds: input.pageIds,
      countries: input.countries,
      items: response.data.map(normalizeAd).filter(isPresent),
      nextCursor: response.paging?.cursors?.after,
      fetchedAt: new Date().toISOString(),
      note: "Lists ads by Facebook Page id through ads_archive search_page_ids. Results can differ from the browser UI.",
    };
  }

  async get(input: GetInput): Promise<GetResult> {
    const id = parseAdArchiveId(input.id);
    return {
      source: this.source,
      item: null,
      fetchedAt: new Date().toISOString(),
      note: `Meta Ad Library API does not provide a reliable official direct lookup by ad archive id (${id}). Use search/list results and their ad_snapshot_url instead.`,
    };
  }

  protected async requestJson(path: string, options: RequestOptions = {}): Promise<unknown> {
    if (!this.config.accessToken) {
      throw new Error("META_AD_LIBRARY_ACCESS_TOKEN is required for Meta Ad Library API calls.");
    }

    const url = new URL(path, this.config.apiBaseUrl);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }

    const response = await fetch(url, {
      method: "GET",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${this.config.accessToken}`,
        "user-agent": this.config.userAgent,
      },
      signal: AbortSignal.timeout(this.config.requestTimeoutMs),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Meta Ad Library API ${response.status}: ${body.slice(0, 500)}`);
    }

    return response.json();
  }

  private async queryAds(query: Record<string, string | number | boolean | undefined>) {
    const response = await this.requestJson("ads_archive", {
      query: {
        fields: AD_FIELDS,
        ...query,
      },
    });
    return GraphAdArchiveResponseSchema.parse(response);
  }
}

export function loadConfigFromEnv(): MetaAdLibraryClientConfig {
  return {
    apiBaseUrl: Bun.env.META_AD_LIBRARY_API_BASE_URL,
    accessToken:
      readCredential("META_AD_LIBRARY_ACCESS_TOKEN") ?? readCredential("META_ACCESS_TOKEN"),
    userAgent: Bun.env.META_AD_LIBRARY_USER_AGENT,
    requestTimeoutMs: parsePositiveInteger(Bun.env.META_AD_LIBRARY_REQUEST_TIMEOUT_MS, 15_000),
  };
}

function normalizeAd(ad: MetaAd): SourceItem | undefined {
  const rawId = asString(ad.ad_archive_id) ?? asString(ad.id);
  if (!rawId) return undefined;

  const bodies = asStringArray(ad.ad_creative_bodies);
  const titles = asStringArray(ad.ad_creative_link_titles);
  const descriptions = asStringArray(ad.ad_creative_link_descriptions);
  const pageName = asString(ad.page_name);
  const title = [pageName, titles?.[0] ?? bodies?.[0] ?? rawId].filter(Boolean).join(": ").slice(0, 160);
  const text = [bodies?.join("\n\n"), descriptions?.join("\n\n")].filter(Boolean).join("\n\n") || undefined;

  return compactItem({
    id: `ad:${rawId}`,
    title: title || `Meta ad ${rawId}`,
    url: validUrl(asString(ad.ad_snapshot_url)),
    text: makeSnippet(text),
    metadata: compactRecord({
      kind: "ad",
      adArchiveId: rawId,
      pageId: asString(ad.page_id),
      pageName,
      deliveryStartTime: asString(ad.ad_delivery_start_time),
      deliveryStopTime: asString(ad.ad_delivery_stop_time),
      publisherPlatforms: asStringArray(ad.publisher_platforms),
      languages: asStringArray(ad.languages),
      creativeBodies: bodies,
      creativeLinkTitles: titles,
      creativeLinkCaptions: asStringArray(ad.ad_creative_link_captions),
      creativeLinkDescriptions: descriptions,
      bylines: asStringArray(ad.bylines) ?? asString(ad.bylines),
      spend: ad.spend,
      impressions: ad.impressions,
      estimatedAudienceSize: ad.estimated_audience_size,
      demographicDistribution: ad.demographic_distribution,
      deliveryByRegion: ad.delivery_by_region,
      currency: asString(ad.currency),
    }),
  });
}

function parseAdArchiveId(input: string): string {
  const trimmed = input.trim();
  const withoutPrefix = trimmed.startsWith("ad:") ? trimmed.slice("ad:".length).trim() : trimmed;
  const fromUrl = parseAdUrl(withoutPrefix);
  if (fromUrl) return fromUrl;
  if (looksLikeUrl(withoutPrefix)) throw new Error("Unsupported Meta Ad Library URL. Use ad:<id> or a Meta Ad Library URL containing id=<id>.");
  if (!/^\d+$/u.test(withoutPrefix)) throw new Error("Meta ad archive id must be numeric or ad:<id>.");
  return withoutPrefix;
}

function parseAdUrl(input: string): string | undefined {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return undefined;
  }
  const host = url.hostname.replace(/^www\./u, "");
  if (host !== "facebook.com" && host !== "meta.com") return undefined;
  const id = url.searchParams.get("id") ?? url.searchParams.get("ad_archive_id");
  return id && /^\d+$/u.test(id) ? id : undefined;
}

function jsonParam(values: string[]): string {
  return JSON.stringify(values);
}

function makeSnippet(value: string | undefined, maxLength = 1200): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength).trim()} ...`;
}

function compactItem(item: SourceItem): SourceItem {
  const metadata = item.metadata ? compactRecord(item.metadata) : undefined;
  return Object.fromEntries(
    Object.entries({
      ...item,
      metadata: metadata && Object.keys(metadata).length > 0 ? metadata : undefined,
    }).filter(([, value]) => value !== undefined),
  ) as SourceItem;
}

function compactRecord(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== undefined && value !== null && !isEmptyArray(value)),
  );
}

function isEmptyArray(value: unknown): boolean {
  return Array.isArray(value) && value.length === 0;
}

function validUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value).toString();
  } catch {
    return undefined;
  }
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function asStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const values = value.map(asString).filter(isPresent);
  return values.length ? values : undefined;
}

function looksLikeUrl(input: string): boolean {
  try {
    new URL(input);
    return true;
  } catch {
    return false;
  }
}

function isPresent<T>(value: T | undefined): value is T {
  return value !== undefined;
}

function parsePositiveInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}
