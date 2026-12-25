import { z } from "zod";

/** 使用者自己的設定。沒有內建任何人的資料：全部可以留空，網站照樣能用。 */
export const placeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(1, "地點要有名稱").max(30),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /** 公尺。山上一定要對，不然預報會用附近較低的地形。 */
  elevation: z.number().min(-500).max(9000),
  timezone: z.string().refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "時區不存在"),
});
export type Place = z.infer<typeof placeSchema>;

export const SEXES = { neutral: "中性", male: "男", female: "女" } as const;
export const BUILDS = { slim: "精瘦", average: "一般", broad: "壯碩" } as const;
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

const bikeSchema = z.object({
  /** 車架主色，自動搭配會偏好同色系的上衣。 */
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/)).max(3).default([]),
  /** 描述車漆與字樣，補足照片看不清楚的地方。 */
  paint: z.string().trim().max(500).default(""),
});
const figureSchema = z.object({ sex: z.enum(keys(SEXES)).default("neutral"), build: z.enum(keys(BUILDS)).default("slim") });

/** 體感低於幾度才穿；null 代表照單品的適溫。 */
const belowSchema = z.number().min(-20, "溫度要在 -20 到 45 度之間").max(45, "溫度要在 -20 到 45 度之間").nullable().default(null);
const EMPTY_BELOW = { longBottoms: null, longSleeves: null, jacket: null, gloves: null };
const preferencesSchema = z.object({
  wearBelow: z.object({ longBottoms: belowSchema, longSleeves: belowSchema, jacket: belowSchema, gloves: belowSchema }).default(EMPTY_BELOW),
  /** 規則表達不了的喜好，原文交給 AI 配色參考。 */
  notes: z.string().trim().max(500).default(""),
});
export type Preferences = z.infer<typeof preferencesSchema>;

export const configSchema = z.object({
  places: z.array(placeSchema).max(12).default([]),
  bike: bikeSchema.default({ colors: [], paint: "" }),
  figure: figureSchema.default({ sex: "neutral", build: "slim" }),
  preferences: preferencesSchema.default({ wearBelow: EMPTY_BELOW, notes: "" }),
});
export type Config = z.infer<typeof configSchema>;
