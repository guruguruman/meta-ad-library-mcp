import { MetaAdLibraryClient } from "../client.js";
import { ListInputSchema, ListResultSchema } from "../schemas.js";

export async function listTool(input: unknown, client = new MetaAdLibraryClient()) {
  return ListResultSchema.parse(await client.list(ListInputSchema.parse(input ?? {})));
}
