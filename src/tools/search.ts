import { MetaAdLibraryClient } from "../client.js";
import { SearchInputSchema, SearchResultSchema } from "../schemas.js";

export async function searchTool(input: unknown, client = new MetaAdLibraryClient()) {
  return SearchResultSchema.parse(await client.search(SearchInputSchema.parse(input)));
}
