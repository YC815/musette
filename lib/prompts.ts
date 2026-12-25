import type { Config } from "./config-schema";
import type { Pool } from "./plan";
import { SLOT_LABEL, type FigureKind, type Item, type Pose } from "./schema";

/** 無臉人台底圖：沒有上傳人物照片時才用。 */
const SEX = { neutral: "", male: "male ", female: "female " };
const BUILD = { slim: "athletic slim", average: "average", broad: "broad, heavier-set" };
const figure = ({ sex, build }: Config["figure"]) =>
  `A smooth matte light-grey full-body studio mannequin with a completely featureless head (no face, no hair), ${BUILD[build]} adult ${SEX[sex]}cyclist proportions, wearing a plain grey form-fitting unitard. ` +
  "Seamless pale grey studio background, soft even light, realistic product photography, whole body in frame with margin, no text, no logos.";

/** 有車的照片就照著畫；沒有就依描述畫一台。 */
const bicycle = (hasPhotos: boolean, paint: string) =>
  hasPhotos
    ? `the exact road bicycle shown in the reference photos.
The reference photos are only for the bicycle: ignore the people, their clothes and the surroundings. Match its frame shape, brakes, wheel depth, handlebar and saddle, and above all its paint and lettering${paint && `: ${paint}`}.`
    : `a road bicycle, ${paint || "plain matte black"}.`;

export const figurePrompt = (pose: Pose, hasBikePhotos: boolean, config: Pick<Config, "bike" | "figure">) => ({
  "stand-front": `${figure(config.figure)} Standing upright facing the camera, arms slightly away from the body.`,
  "stand-back": `${figure(config.figure)} Standing upright seen from directly behind, arms slightly away from the body.`,
  "ride-side": `${figure(config.figure)} Exact side view facing right (drive side), hands on the brake hoods, both wheels fully in frame, no water bottle, saddle bag or lights. Riding ${bicycle(hasBikePhotos, config.bike.paint)}`,
})[pose];

export const ASPECT: Record<Pose, string> = { "stand-front": "2:3", "stand-back": "2:3", "ride-side": "3:2" };

/** 用上傳的人物照組裝底圖；只取臉、髮型、膚色和體型，不沿用人物的衣服和背景。 */
const personFigure =
  "Use the reference photos of the same adult cyclist only to keep this person's identity and build: face, hair, skin tone, body shape and proportions. Ignore their clothes, bicycles, backgrounds and any other people. Do not slim, enhance or beautify the person. " +
  "Create a realistic full-body studio photo of this exact person wearing a plain matte light-grey form-fitting cycling base layer (long-sleeve top and shorts, no logos or patterns), seamless pale grey studio background, soft even light, product photography, whole body in frame with margin, no text, no logos.";

const personBicycle = (hasPhotos: boolean, paint: string) =>
  hasPhotos
    ? `the exact road bicycle shown in the bicycle reference photos.
Those photos are only for the bicycle: ignore the people and backgrounds. Match its frame shape, brakes, wheel depth, handlebar and saddle, and above all its paint and lettering${paint && `: ${paint}`}.`
    : `a road bicycle, ${paint || "plain matte black"}.`;

export const personFigurePrompt = (pose: Pose, hasBikePhotos: boolean, config: Pick<Config, "bike">) => ({
  "stand-front": `${personFigure} Standing upright facing the camera, arms slightly away from the body.`,
  "stand-back": `${personFigure} Standing upright seen from directly behind, arms slightly away from the body.`,
  "ride-side": `${personFigure} Exact side view facing right (drive side), hands on the brake hoods, both wheels fully in frame, no water bottle, saddle bag or lights. Riding ${personBicycle(hasBikePhotos, config.bike.paint)}`,
})[pose];

const itemList = (items: Item[]) => items.map((i, n) => `Image ${n + 2}: ${i.slot} (${SLOT_LABEL[i.slot]}) — ${i.label}`).join("\n");

const mannequinPrompt = (items: Item[]) =>
  `Image 1 is a studio mannequin. Dress it in exactly the cycling garments and gear shown in the other images.
${itemList(items)}
Rules:
- Keep the mannequin's pose, proportions, featureless head, camera angle, background and bicycle (if any) from image 1.
- Reproduce each item faithfully: colours, pattern placement, panel seams, sleeve length, leg length and logo position. Do not invent logos or text.
- The item photos may include a hanger, price tag or cast shadow: ignore those.
- Cycling fit: garments sit close to the body. Bib straps go under the jersey. Socks go over the ankle and into the shoes.
- Body areas with no item stay as the plain grey mannequin. Add nothing else.`;

const personLookPrompt = (items: Item[]) =>
  `Image 1 is a studio reference photo of an adult cyclist. Edit only what they wear: put on exactly the cycling garments and gear shown in the other images, replacing whatever they wear on those body areas.
${itemList(items)}
Rules:
- Keep everything else in image 1 unchanged: face, hair, skin tone, body shape and proportions, pose, bicycle (if any), background, lighting and framing.
- Do not slim, enhance or beautify the person.
- Reproduce each item faithfully: colours, pattern placement, panel seams, sleeve length, leg length and logo position. Do not invent logos or text.
- The item photos may include a hanger, price tag or cast shadow: ignore those.
- Cycling fit: garments sit close to the body, opaque fabric. Bib straps go under the jersey. Socks go over the ankle and into the shoes.
- Clothing and gear not covered by the listed items stay as in image 1.`;

export const lookPrompt = (items: Item[], figure: FigureKind = "mannequin") =>
  (figure === "person" ? personLookPrompt : mannequinPrompt)(items);

const POOL_LABEL: Record<Exclude<keyof Pool, "fixed">, string> = {
  outer: "外層", jersey: "車衣", armwarmers: "袖套", bottoms: "車褲", socks: "襪子", helmet: "安全帽",
};
const PATTERN = { solid: "素色", block: "色塊", print: "滿版印花" };

/** 冷熱和長短已經篩好，AI 只管好不好看。 */
export const stylistPrompt = (pool: Pool, { bike, preferences }: Pick<Config, "bike" | "preferences">, count: number, avoid: string[][]) =>
  `你是公路車穿搭的造型師。從下面的衣櫃挑出 ${count} 套好看、彼此風格明顯不同的搭配。單品都已經符合今天的天氣，只要考慮配色和整體造型。

${(Object.keys(POOL_LABEL) as (keyof typeof POOL_LABEL)[]).filter((k) => pool[k].length).map((k) =>
  `## ${POOL_LABEL[k]}（${k}）\n${pool[k].map((i) => `- ${i.id}：${i.label}｜${PATTERN[i.style.pattern]}｜主色到配色 ${i.style.colors.join("、")}${i.brand ? `｜${i.brand}` : ""}`).join("\n")}`).join("\n\n")}

## 車
${[bike.colors.length && `車架顏色 ${bike.colors.join("、")}`, bike.paint].filter(Boolean).join("；") || "沒有資料，不要提到車"}

## 這個人的偏好
${preferences.notes || "沒有特別說明"}

## 配色原則
- 全身控制在三個主要顏色內；一套只有一個主角，其他單品退後。
- 印花或大色塊配素色。襪子、安全帽要呼應身上已有的顏色，或刻意當唯一的亮點。
- 風衣會完全蓋住車衣，有風衣時以風衣為主角，車衣挑敞開時也好看的。
- ${count} 套之間盡量換主角，不要只差一雙襪子。
${avoid.length ? `\n## 已經配過，不要重複\n${avoid.map((ids) => `- ${ids.join("、")}`).join("\n")}\n` : ""}
每套給：
- title：8 個字以內的名字，講顏色或感覺
- reason：一句話 40 字以內，具體說哪個顏色呼應哪裡
用台灣繁體中文，不要在文字裡寫 id。`;
