import { z } from "zod";

/** 每個部位同時只能穿一件；順序就是由上到下、由外到內的顯示順序。 */
export const SLOTS = [
  "helmet", "glasses", "jacket", "vest", "jersey", "baselayer",
  "armwarmers", "gloves", "bottoms", "socks", "shoes",
] as const;
export type Slot = (typeof SLOTS)[number];

export const SLOT_LABEL: Record<Slot, string> = {
  helmet: "安全帽", glasses: "眼鏡", jacket: "風衣外套", vest: "背心", jersey: "車衣",
  baselayer: "底層衣", armwarmers: "袖套", gloves: "手套", bottoms: "車褲", socks: "襪子", shoes: "卡鞋",
};

/** 挑選順序：每次都會穿戴的在前，看天氣才加的在後。 */
export const ESSENTIAL: Slot[] = ["jersey", "bottoms", "socks", "helmet", "gloves", "glasses", "shoes"];
export const EXTRA: Slot[] = ["jacket", "vest", "armwarmers", "baselayer"];

export const VIEWS = ["front", "back", "side", "detail"] as const;
export type View = (typeof VIEWS)[number];

export const idSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id 只能用小寫英數和 -");

/** 檔名固定由 view 和序號推得，例：front.jpg、front.cut.webp、front.ref.jpg。 */
export const photoSchema = z.object({
  view: z.enum(VIEWS),
  file: z.string().regex(/^[a-z0-9-]+$/),
  original: z.string(),
});

/** 自動搭配用。沒有 style 的單品不會被推薦。 */
export const styleSchema = z.object({
  /** 主色在前，最多三個，填實物在日光下的顏色。 */
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/)).min(1).max(3),
  pattern: z.enum(["solid", "block", "print"]),
  /** 適合的體感溫度範圍（°C）。 */
  temp: z.tuple([z.number(), z.number()]).refine(([min, max]) => min < max, "下限要小於上限"),
});

export const LENGTHS = ["short", "long"] as const;
export type Length = (typeof LENGTHS)[number];

export const itemSchema = z.object({
  id: idSchema,
  slot: z.enum(SLOTS),
  brand: z.string().nullable(),
  /** 官方商品名；查不到就 null，不准猜。 */
  name: z.string().nullable(),
  /** 看照片就能寫的描述，永遠有值。 */
  label: z.string().min(1),
  colorway: z.string().nullable().default(null),
  /** confirmed：圖和名稱都對上；likely：款式對、細節沒把握；unknown：查不到。 */
  match: z.enum(["pending", "confirmed", "likely", "unknown"]).default("pending"),
  productUrl: z.url().nullable().default(null),
  official: z.object({ file: z.string(), imageUrl: z.url() }).nullable().default(null),
  notes: z.string().default(""),
  style: styleSchema.nullable().default(null),
  /** 車衣的袖長、車褲的褲長、手套的指長。沒標就由適溫推（見 lib/plan.ts）。 */
  length: z.enum(LENGTHS).nullable().default(null),
  /** 使用者手動標的「只存檔」：留在衣櫃，但不推薦、也不出現在搭配頁的挑選清單。 */
  archiveOnly: z.boolean().default(false),
  photos: z.array(photoSchema).min(1),
  addedAt: z.string(),
});
export type Item = z.infer<typeof itemSchema>;

export const POSES = ["stand-front", "stand-back", "ride-side"] as const;
export type Pose = (typeof POSES)[number];
export const POSE_LABEL: Record<Pose, string> = {
  "stand-front": "站姿正面", "stand-back": "站姿背面", "ride-side": "騎乘側面",
};

/** 底圖是用無臉人台，還是用使用者上傳的人物照片組裝。 */
export type FigureKind = "mannequin" | "person";

/** 組裝底圖的狀態；version 是圖檔時間，拿來讓瀏覽器換新圖。 */
export type FigureStatus = {
  pose: Pose;
  ready: boolean;
  version: number | null;
  elapsedMs: number | null;
  error: string | null;
};

export const lookSchema = z.object({
  key: z.string(),
  pose: z.enum(POSES),
  /** 圖裡看得到的單品。 */
  itemIds: z.array(idSchema),
  /** 用到這張圖的整套搭配，含被遮住的；外套遮住的車衣不同時，同一張圖會屬於好幾套。 */
  outfits: z.array(z.array(idSchema)).default([]),
  model: z.string(),
  costUsd: z.number().nullable(),
  tookMs: z.number().nullable().default(null),
  createdAt: z.string(),
});
export type Look = z.infer<typeof lookSchema>;

/** 一個姿勢目前的狀態；elapsedMs 有值代表正在生。 */
export type Shot = { pose: Pose; look: Look | null; elapsedMs: number | null; error: string | null };

/** 可以脫掉、看裡面那件的外層。 */
export const isOuter = (i: Item) => i.slot === "jacket" || i.slot === "vest";

/** 沒查到商品名就用外觀描述的第一段。 */
export const nameOf = (i: Item) => i.name ?? i.label.split("，")[0];
