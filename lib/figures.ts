import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { readConfig, writeConfig } from "./config";
import type { Config } from "./config-schema";
import { once } from "./once";
import { generateImage } from "./openrouter";
import { ASPECT, figurePrompt } from "./prompts";
import { POSES, type Pose } from "./schema";
import { dataPath, writeAtomic } from "./store";

const run = promisify(execFile);
const figureFile = (pose: Pose) => dataPath("figures", `${pose}.img`);

export const readFigure = (pose: Pose) => readFile(figureFile(pose)).catch(() => null);

export async function missingFigures(): Promise<Pose[]> {
  const found = await Promise.all(POSES.map(readFigure));
  return POSES.filter((_, i) => !found[i]);
}

/** 自己那台車的照片；只有騎乘姿勢用得到，沒有就畫一台素黑的。 */
export const listBikePhotos = async () => (await readdir(dataPath("bike")).catch(() => [])).filter((n) => /^[a-z0-9-]+\.jpg$/.test(n)).sort();

/** 人台底圖每個姿勢只生一次；體型或車改了才重生。 */
export const ensureFigure = (pose: Pose) =>
  once(`figure:${pose}`, async () => {
    const existing = await readFigure(pose);
    if (existing) return existing;
    const names = pose === "ride-side" ? await listBikePhotos() : [];
    const photos = await Promise.all(names.map((n) => readFile(dataPath("bike", n))));
    const { bytes } = await generateImage(figurePrompt(pose, photos.length > 0, await readConfig()), ASPECT[pose], photos);
    await writeAtomic(figureFile(pose), bytes);
    return Buffer.from(bytes);
  });

/** 舊人台搬到 figures/old，不刪；下次生圖才會用新設定重生。 */
async function retire(poses: Pose[]) {
  await mkdir(dataPath("figures", "old"), { recursive: true });
  for (const pose of poses)
    await rename(figureFile(pose), dataPath("figures", "old", `${pose}-${Date.now()}.img`)).catch((e: NodeJS.ErrnoException) => { if (e.code !== "ENOENT") throw e; });
}

export async function updateConfig(next: Config) {
  const before = await readConfig();
  await writeConfig(next);
  if (before.figure.sex !== next.figure.sex || before.figure.build !== next.figure.build) await retire([...POSES]);
  else if (before.bike.paint !== next.bike.paint) await retire(["ride-side"]);
}

export async function addBikePhoto(bytes: Uint8Array) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const raw = dataPath("bike", `.${id}.upload`);
  await writeAtomic(raw, bytes);
  try {
    await run("magick", [`${raw}[0]`, "-auto-orient", "-resize", "1400x1400>", "-strip", "-quality", "86", dataPath("bike", `${id}.jpg`)]);
  } finally {
    await rm(raw, { force: true });
  }
  await retire(["ride-side"]);
}

/** 移到 bike/removed，不刪。 */
export async function removeBikePhoto(name: string) {
  if (!(await listBikePhotos()).includes(name)) return;
  await mkdir(dataPath("bike", "removed"), { recursive: true });
  await rename(dataPath("bike", name), dataPath("bike", "removed", path.basename(name)));
  await retire(["ride-side"]);
}
