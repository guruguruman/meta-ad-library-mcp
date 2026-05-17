import { MetaAdLibraryClient } from "../client.js";
import { ConfigInputSchema, ConfigResultSchema } from "../schemas.js";

export async function configTool(input: unknown, client = new MetaAdLibraryClient()) {
  ConfigInputSchema.parse(input ?? {});
  return ConfigResultSchema.parse(client.configStatus());
}
