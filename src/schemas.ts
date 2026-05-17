import { z } from "zod/v4";

export const LimitSchema = z.coerce.number().int().min(1).max(50).default(10);

const CursorStringSchema = z.string().trim().min(1);
const CountryListSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2}(,[A-Za-z]{2})*$/u, "countries must be comma-separated ISO alpha-2 country codes.")
  .transform((value) => value.split(",").map((country) => country.trim().toUpperCase()));
const PageIdsSchema = z
  .string()
  .trim()
  .regex(/^\d+(,\d+)*$/u, "pageIds must be comma-separated numeric Facebook Page ids.")
  .transform((value) => value.split(",").map((id) => id.trim()));
const DateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/u, "Dates must use YYYY-MM-DD.");
const CsvWordListSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z_]+(,[A-Za-z_]+)*$/u, "Must be a comma-separated list.")
  .transform((value) => value.split(",").map((item) => item.trim().toUpperCase()));

export const ActiveStatusSchema = z.enum(["ACTIVE", "INACTIVE", "ALL"]).default("ACTIVE");
export const AdTypeSchema = z
  .enum(["ALL", "POLITICAL_AND_ISSUE_ADS", "HOUSING_ADS", "EMPLOYMENT_ADS", "CREDIT_ADS"])
  .default("ALL");
export const MediaTypeSchema = z.enum(["ALL", "IMAGE", "VIDEO", "MEME", "IMAGE_AND_MEME", "NONE"]).default("ALL");
export const ListKindSchema = z.enum(["page-ads"]).default("page-ads");

function validateDateRange(
  input: { deliveryDateMin?: string; deliveryDateMax?: string },
  context: { addIssue: (issue: { code: "custom"; message: string; path?: Array<string | number> }) => void },
): void {
  if (!input.deliveryDateMin || !input.deliveryDateMax) return;
  if (input.deliveryDateMin <= input.deliveryDateMax) return;
  context.addIssue({ code: "custom", path: ["deliveryDateMax"], message: "deliveryDateMax must be later than or equal to deliveryDateMin." });
}

export const SearchInputSchema = z
  .object({
    query: z.string().trim().min(1).describe("Meta Ad Library search_terms keyword query."),
    countries: CountryListSchema.default(["US"]).describe("Comma-separated countries reached, such as US or US,GB."),
    activeStatus: ActiveStatusSchema.describe("Ad active status filter."),
    adType: AdTypeSchema.describe("Meta Ad Library ad_type filter."),
    mediaType: MediaTypeSchema.describe("Meta Ad Library media_type filter."),
    platforms: CsvWordListSchema.optional().describe("Optional comma-separated publisher platforms such as FACEBOOK,INSTAGRAM."),
    languages: CsvWordListSchema.optional().describe("Optional comma-separated content language codes."),
    deliveryDateMin: DateSchema.optional().describe("Earliest ad delivery date, YYYY-MM-DD."),
    deliveryDateMax: DateSchema.optional().describe("Latest ad delivery date, YYYY-MM-DD."),
    cursor: CursorStringSchema.optional().describe("Graph API paging cursor from a prior response."),
    limit: LimitSchema.describe("Maximum number of ads to return."),
  })
  .superRefine(validateDateRange);

export const ListInputSchema = z
  .object({
    kind: ListKindSchema.describe("Which Meta Ad Library list view to retrieve."),
    pageIds: PageIdsSchema.describe("Comma-separated Facebook Page ids to search."),
    countries: CountryListSchema.default(["US"]).describe("Comma-separated countries reached, such as US or US,GB."),
    activeStatus: ActiveStatusSchema.describe("Ad active status filter."),
    adType: AdTypeSchema.describe("Meta Ad Library ad_type filter."),
    mediaType: MediaTypeSchema.describe("Meta Ad Library media_type filter."),
    platforms: CsvWordListSchema.optional().describe("Optional comma-separated publisher platforms such as FACEBOOK,INSTAGRAM."),
    deliveryDateMin: DateSchema.optional().describe("Earliest ad delivery date, YYYY-MM-DD."),
    deliveryDateMax: DateSchema.optional().describe("Latest ad delivery date, YYYY-MM-DD."),
    cursor: CursorStringSchema.optional().describe("Graph API paging cursor from a prior response."),
    limit: LimitSchema.describe("Maximum number of ads to return."),
  })
  .superRefine(validateDateRange);

export const GetInputSchema = z.object({
  id: z.string().trim().min(1).describe("Meta ad archive id. Direct official lookup is not available; this returns a constraint note."),
});

export const HealthInputSchema = z.object({});
export const ConfigInputSchema = z.object({});

export const SourceItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string().url().optional(),
  text: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const HealthResultSchema = z.object({
  ok: z.boolean(),
  source: z.string(),
  configured: z.boolean(),
  apiBaseUrl: z.string().optional(),
  hasApiKey: z.boolean(),
  hasAccessToken: z.boolean(),
  checkedAt: z.string(),
  note: z.string().optional(),
});

export const ConfigResultSchema = z.object({
  ok: z.boolean(),
  source: z.string(),
  configured: z.boolean(),
  apiBaseUrl: z.string().optional(),
  hasApiKey: z.boolean(),
  hasAccessToken: z.boolean(),
  requestTimeoutMs: z.number().int().positive(),
  checkedAt: z.string(),
  note: z.string().optional(),
});

export const SearchResultSchema = z.object({
  source: z.string(),
  query: z.string(),
  countries: z.array(z.string()),
  items: z.array(SourceItemSchema),
  nextCursor: z.string().optional(),
  fetchedAt: z.string(),
  note: z.string().optional(),
});

export const ListResultSchema = z.object({
  source: z.string(),
  sourceKind: ListKindSchema,
  pageIds: z.array(z.string()),
  countries: z.array(z.string()),
  items: z.array(SourceItemSchema),
  nextCursor: z.string().optional(),
  warnings: z.array(z.string()).optional(),
  fetchedAt: z.string(),
  note: z.string().optional(),
});

export const GetResultSchema = z.object({
  source: z.string(),
  item: SourceItemSchema.nullable(),
  fetchedAt: z.string(),
  note: z.string().optional(),
});

export const MetaAdSchema = z.record(z.string(), z.unknown());

export const GraphAdArchiveResponseSchema = z
  .object({
    data: z.array(MetaAdSchema).default([]),
    paging: z
      .object({
        cursors: z
          .object({
            after: z.string().optional(),
          })
          .passthrough()
          .optional(),
        next: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export type SearchInput = z.infer<typeof SearchInputSchema>;
export type ListInput = z.infer<typeof ListInputSchema>;
export type GetInput = z.infer<typeof GetInputSchema>;
export type SourceItem = z.infer<typeof SourceItemSchema>;
export type HealthResult = z.infer<typeof HealthResultSchema>;
export type ConfigResult = z.infer<typeof ConfigResultSchema>;
export type SearchResult = z.infer<typeof SearchResultSchema>;
export type ListResult = z.infer<typeof ListResultSchema>;
export type GetResult = z.infer<typeof GetResultSchema>;
export type MetaAd = z.infer<typeof MetaAdSchema>;
