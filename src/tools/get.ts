import { MetaAdLibraryClient } from "../client.js";
import { GetInputSchema, GetResultSchema } from "../schemas.js";

export async function getTool(input: unknown, client = new MetaAdLibraryClient()) {
  return GetResultSchema.parse(await client.get(GetInputSchema.parse(input)));
}
