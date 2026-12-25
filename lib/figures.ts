import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { readConfig, writeConfig } from "./config";
import type { Config } from "./config-schema";
import { once } from "./once";
import { ApiError, generateImage, hasKey } from "./openrouter";
import { ASPECT, figurePrompt, personFigurePrompt } from "./prompts";
import { POSES, type FigureKind, type FigureStatus, type Pose } from "./schema";
import { dataPath, writeAtomic } from "./store";

const run = promisify(execFile);
const figureFile = (pose: Pose) => dataPath("figures", `${pose}.img`);
const PHOTO_NAME = /^[a-z0-9-]+\.jpg$/;
const MAX_PERSON_REFS = 6;
const MAX_BIKE_REFS = 4;

export const readFigure = (pose: Pose) => readFile(figureFile(pose)).catch(() => null);

export async function missingFigures(): Promise<Pose[]> {
  const found = await Promise.all(POSES.map(readFigure));
  return POSES.filter((_, i) => !found[i]);
}

/** 自己的車照；只有騎乘姿勢用得到，沒有就畫一台素黑的。 */
export const listBikePhotos = async () => (await readdir(dataPath("bike")).catch(() => [])).filter((n) => PHOTO_NAME.test(n)).sort();
/** 上傳的人物照；有照片時底圖改用人物照組裝。 */
export const listPersonPhotos = async () => (await readdir(dataPath("person")).catch(() => [])).filter((n) => PHOTO_NAME.test(n)).sort();

export const figureKind = async (): Promise<FigureKind> => ((await listPersonPhotos()).length ? "person" : "mannequin");

/** 從全部照片挑張數上限內、平均分布的參考圖，避免只用到前面幾張。 */
function sample<T>(list: T[], max: number): T[] {
  if (list.length <= max) return list;
  if (max <= 1) return list.slice(0, Math.max(0, max));
  return Array.from({ length: max }, (_, i) => list[Math.round((i * (list.length - 1)) / (max - 1))]);
}

async function readSample(dir: "bike" | "person", names: string[], max: number) {
  const picked = sample(names, max);
  return Promise.all(picked.map((n) => readFile(dataPath(dir, n))));
}

async function generateFigure(pose: Pose): Promise<Buffer> {
  const config = await readConfig();
  if ((await figureKind()) === "person") {
    const people = await listPersonPhotos();
    if (!people.length) throw new ApiError("找不到人物照片，再到設定上傳", 400);
    const bikes = pose === "ride-side" ? await listBikePhotos() : [];
    // 背面和騎乘沿用已生的正面當作同一個人的基準。
    const front = pose === "stand-front" ? null : await readFigure("stand-front");
    const refs = [
      ...(front ? [front] : []),
      ...(await readSample("person", people, MAX_PERSON_REFS)),
      ...(bikes.length ? await readSample("bike", bikes, MAX_BIKE_REFS) : []),
    ];
    const { bytes } = await generateImage(personFigurePrompt(pose, bikes.length > 0, config), ASPECT[pose], refs);
    await writeAtomic(figureFile(pose), bytes);
    return Buffer.from(bytes);
  }

  const names = pose === "ride-side" ? await listBikePhotos() : [];
  const photos = await Promise.all(names.map((n) => readFile(dataPath("bike", n))));
  const { bytes } = await generateImage(figurePrompt(pose, photos.length > 0, config), ASPECT[pose], photos);
  await writeAtomic(figureFile(pose), bytes);
  return Buffer.from(bytes);
}

/** 底圖每個姿勢只生一次；缺了才呼叫 AI。 */
export const ensureFigure = (pose: Pose) =>
  once(`figure:${pose}`, async () => {
    const existing = await readFigure(pose);
    if (existing) return existing;
    return generateFigure(pose);
  });

/** 舊底圖搬到 figures/old，不刪。 */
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

async function addPhoto(dir: "bike" | "person", bytes: Uint8Array) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const raw = dataPath(dir, `.${id}.upload`);
  await writeAtomic(raw, bytes);
  try {
    await run("magick", [`${raw}[0]`, "-auto-orient", "-resize", "1400x1400>", "-strip", "-quality", "86", dataPath(dir, `${id}.jpg`)]);
  } finally {
    await rm(raw, { force: true });
  }
}

export async function addBikePhoto(bytes: Uint8Array) {
  await addPhoto("bike", bytes);
  await retire(["ride-side"]);
}

/** 移到 bike/removed，不刪。 */
export async function removeBikePhoto(name: string) {
  if (!(await listBikePhotos()).includes(name)) return;
  await mkdir(dataPath("bike", "removed"), { recursive: true });
  await rename(dataPath("bike", name), dataPath("bike", "removed", path.basename(name)));
  await retire(["ride-side"]);
}

export async function addPersonPhoto(bytes: Uint8Array) {
  await addPhoto("person", bytes);
  await retire([...POSES]);
}

/** 移到 person/removed，不刪。 */
export async function removePersonPhoto(name: string) {
  if (!(await listPersonPhotos()).includes(name)) return;
  await mkdir(dataPath("person", "removed"), { recursive: true });
  await rename(dataPath("person", name), dataPath("person", "removed", path.basename(name)));
  await retire([...POSES]);
}

const assembling = new Map<Pose, number>();
const failed = new Map<Pose, string>();

/** 三個姿勢各自的底圖狀態與進度，不花錢。 */
export async function readFigureStatus(): Promise<FigureStatus[]> {
  return Promise.all(POSES.map(async (pose) => {
    const info = await stat(figureFile(pose)).catch(() => null);
    const startedAt = assembling.get(pose);
    const elapsedMs = startedAt === undefined ? null : Date.now() - startedAt;
    return {
      pose,
      ready: info !== null && startedAt === undefined,
      version: info?.mtimeMs ?? null,
      elapsedMs,
      error: info ? null : (failed.get(pose) ?? null),
    };
  }));
}

/** 依序生正面，再用正面當基準生背面和騎乘；同一個姿勢不會重複開跑。 */
async function assemble(todo: Pose[]) {
  const runPose = async (pose: Pose) => {
    try {
      await ensureFigure(pose);
    } catch (e) {
      console.error(e);
      failed.set(pose, e instanceof ApiError ? e.message : "生圖失敗，看伺服器紀錄");
    } finally {
      assembling.delete(pose);
    }
  };
  if (todo.includes("stand-front")) {
    await runPose("stand-front");
    await Promise.all(todo.filter((p) => p !== "stand-front").map(runPose));
  } else {
    await Promise.all(todo.map(runPose));
  }
}

/** 立刻回傳，三張底圖在背景生；進度用 readFigureStatus 看。 */
export async function startFigures(force = false): Promise<FigureStatus[]> {
  if (!hasKey()) throw new ApiError("還沒設定 OPENROUTER_API_KEY", 503);
  if (!(await listPersonPhotos()).length) throw new ApiError("先加至少一張人物照片", 400);
  if (force) {
    if (assembling.size) throw new ApiError("底圖正在組裝，等它跑完", 409);
    await retire([...POSES]);
  }
  const status = await readFigureStatus();
  const todo = status.filter((s) => !s.ready && !assembling.has(s.pose)).map((s) => s.pose);
  for (const pose of todo) {
    assembling.set(pose, Date.now());
    failed.delete(pose);
  }
  if (todo.length) void assemble(todo);
  return readFigureStatus();
}
