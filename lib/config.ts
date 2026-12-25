import { readFile } from "node:fs/promises";
import { z } from "zod";
import { dataPath } from "./store";

const placeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), name: z.string(), lat: z.number(), lon: z.number(),
  /** 山上要自己給海拔（公尺），不然預報會用附近較低的地形。 */
  elevation: z.number(),
});
export type Place = z.infer<typeof placeSchema>;

const configSchema = z.object({
  timezone: z.string().default("Europe/Paris"),
  places: z.array(placeSchema).min(1).default([
    { id: "alpe-d-huez", name: "Alpe d'Huez", lat: 45.0922, lon: 6.0703, elevation: 1850 },
    { id: "paris", name: "Paris", lat: 48.8566, lon: 2.3522, elevation: 35 },
  ]),
  bike: z.object({
    /** 車架主色，自動搭配會挑同色系的上衣；空的就不看車色。 */
    colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/)).default([]),
    /** 英文描述車漆與字樣，補足照片看不清楚的地方。 */
    paint: z.string().default(""),
  }).default({ colors: [], paint: "" }),
});

/** 個人設定放 data/config.json，不進 git；沒有這個檔就用範例值。 */
export async function readConfig() {
  const raw = await readFile(dataPath("config.json"), "utf8").catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return "{}";
    throw e;
  });
  return configSchema.parse(JSON.parse(raw));
}
