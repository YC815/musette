import { readFile } from "node:fs/promises";
import { z } from "zod";
import { readConfig } from "./config";
import type { Config } from "./config-schema";
import { sha } from "./look-key";
import { once } from "./once";
import { ApiError, generateJson, TEXT_MODEL } from "./openrouter";
import { poolFor, type Plan, type Pool } from "./plan";
import { stylistPrompt } from "./prompts";
import { idSchema, type Item } from "./schema";
import { dataPath, listItems, writeAtomic } from "./store";

const COUNT = 4;
/** 同一種條件最多留幾套；舊的被擠掉。 */
const KEEP = 12;

const suggestionSchema = z.object({ ids: z.array(idSchema), title: z.string(), reason: z.string() });
export type Suggestion = z.infer<typeof suggestionSchema>;
const fileSchema = z.object({ model: z.string(), costUsd: z.number().nullable(), outfits: z.array(suggestionSchema) });

const CHOICES = ["outer", "jersey", "armwarmers", "bottoms", "socks", "helmet"] as const satisfies (keyof Pool)[];

/** 能挑的 id 直接寫進格式，模型挑不到清單外的東西。 */
const replySchema = (pool: Pool) => {
  const slots = CHOICES.filter((c) => pool[c].length).map((c) => [c, z.enum(pool[c].map((i) => i.id))]);
  return z.object({ outfits: z.array(z.object({ pick: z.object(Object.fromEntries(slots) as Record<string, z.ZodEnum>), title: z.string(), reason: z.string() })) });
};

/** 能挑的單品、偏好或車改了就換一份；天氣小變動不影響，不會重付。 */
const suggestionFile = (pool: Pool, config: Config) =>
  dataPath("suggestions", `${sha(JSON.stringify([TEXT_MODEL, stylistPrompt(pool, config, COUNT, [])])).slice(0, 20)}.json`);

async function readSuggestions(file: string): Promise<Suggestion[]> {
  const raw = await readFile(file, "utf8").catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  return raw === null ? [] : fileSchema.parse(JSON.parse(raw)).outfits;
}

/** 只讀配過的，不花錢。 */
export const savedSuggestions = (items: Item[], plan: Plan, feels: number | null, config: Config) =>
  readSuggestions(suggestionFile(poolFor(items, plan, feels), config));

/** 請 AI 再配一批，會花錢；避開已經配過的，新的排前面。 */
export async function suggestOutfits(plan: Plan, feels: number | null): Promise<Suggestion[]> {
  const [items, config] = await Promise.all([listItems(), readConfig()]);
  const pool = poolFor(items, plan, feels);
  if (!pool.jersey.length || !pool.bottoms.length) throw new ApiError("這種類型湊不出一套，換個選項", 400);
  const file = suggestionFile(pool, config);
  return once(`suggest:${file}`, async () => {
    const before = await readSuggestions(file);
    const { data, costUsd } = await generateJson(stylistPrompt(pool, config, COUNT, before.map((s) => s.ids)), replySchema(pool));
    const seen = new Set(before.map((s) => s.ids.join()));
    const added = data.outfits
      .map((o) => ({ ids: Object.values(o.pick).map(String), title: o.title, reason: o.reason }))
      .filter((s) => !seen.has(s.ids.join()) && seen.add(s.ids.join()));
    if (!added.length) throw new ApiError("AI 想不出新的組合了，換個類型試試", 502);
    const outfits = [...added, ...before].slice(0, KEEP);
    await writeAtomic(file, JSON.stringify({ model: TEXT_MODEL, costUsd, outfits }, null, 2) + "\n");
    return outfits;
  });
}
