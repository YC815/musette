import { readFile } from "node:fs/promises";
import { configSchema, type Config } from "./config-schema";
import { dataPath, writeAtomic } from "./store";

export async function readConfig(): Promise<Config> {
  const raw = await readFile(dataPath("config.json"), "utf8").catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return "{}";
    throw e;
  });
  return configSchema.parse(JSON.parse(raw));
}

export const writeConfig = (config: Config) => writeAtomic(dataPath("config.json"), JSON.stringify(configSchema.parse(config), null, 2) + "\n");
