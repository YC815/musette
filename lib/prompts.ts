import type { Config } from "./config-schema";
import { SLOT_LABEL, type Item, type Pose } from "./schema";

/** 底圖是無臉人台，不是真人照片。 */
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

const itemList = (items: Item[]) => items.map((i, n) => `Image ${n + 2}: ${i.slot} (${SLOT_LABEL[i.slot]}) — ${i.label}`).join("\n");

export const lookPrompt = (items: Item[]) =>
  `Image 1 is a studio mannequin. Dress it in exactly the cycling garments and gear shown in the other images.
${itemList(items)}
Rules:
- Keep the mannequin's pose, proportions, featureless head, camera angle, background and bicycle (if any) from image 1.
- Reproduce each item faithfully: colours, pattern placement, panel seams, sleeve length, leg length and logo position. Do not invent logos or text.
- The item photos may include a hanger, price tag or cast shadow: ignore those.
- Cycling fit: garments sit close to the body. Bib straps go under the jersey. Socks go over the ankle and into the shoes.
- Body areas with no item stay as the plain grey mannequin. Add nothing else.`;
