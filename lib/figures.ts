import { readdir, readFile } from "node:fs/promises";
import { readConfig } from "./config";
import { once } from "./once";
import { generateImage } from "./openrouter";
import { ASPECT, figurePrompt } from "./prompts";
import type { Pose } from "./schema";
import { dataPath, writeAtomic } from "./store";

const figureFile = (pose: Pose) => dataPath("figures", `${pose}.img`);

export const readFigure = (pose: Pose) => readFile(figureFile(pose)).catch(() => null);

/** 自己那台車的照片；只有騎乘姿勢用得到。 */
async function bikePhotos() {
  const names = await readdir(dataPath("bike")).catch(() => []);
  return Promise.all(names.filter((n) => n.endsWith(".jpg")).sort().map((n) => readFile(dataPath("bike", n))));
}

/** 人台底圖每個姿勢只生一次。要換車：換掉 data/bike 的照片，刪掉 data/figures/ride-side.img。 */
export const ensureFigure = (pose: Pose) =>
  once(`figure:${pose}`, async () => {
    const existing = await readFigure(pose);
    if (existing) return existing;
    const photos = pose === "ride-side" ? await bikePhotos() : [];
    const { bike } = await readConfig();
    const { bytes } = await generateImage(figurePrompt(pose, photos.length > 0, bike.paint), ASPECT[pose], photos);
    await writeAtomic(figureFile(pose), bytes);
    return Buffer.from(bytes);
  });
