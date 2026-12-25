import { readFile } from "node:fs/promises";
import path from "node:path";
import { generateImage, hasKey, IMAGE_MODEL, ApiError } from "./openrouter";
import { lookKey, sha } from "./look-key";
import { photoFor, visibleItems } from "./outfit";
import { ensureFigure, figureKind, readFigure } from "./figures";
import { once } from "./once";
import { ASPECT, lookPrompt } from "./prompts";
import { POSES, type FigureKind, type Item, type Look, type Pose, type Shot } from "./schema";
import { dataPath, itemDir, readItem, readLook, writeAtomic } from "./store";

export async function loadOutfit(ids: string[]): Promise<Item[]> {
  const items = visibleItems((await Promise.all(ids.map(readItem))).filter((i): i is Item => i !== null));
  if (!items.length) throw new ApiError("至少選一件", 400);
  return items;
}

async function plan(items: Item[], pose: Pose, kind: FigureKind, base: Uint8Array) {
  const refs = await Promise.all(items.map((i) => readFile(path.join(itemDir(i.id), `${photoFor(i, pose).file}.ref.jpg`))));
  const prompt = lookPrompt(items, kind);
  const key = lookKey({ pose, model: IMAGE_MODEL, prompt, figureHash: sha(base), refHashes: refs.map(sha) });
  return { refs, prompt, key };
}

/** 只查快取，不花錢。 */
export async function findLook(items: Item[], pose: Pose): Promise<Look | null> {
  const base = await readFigure(pose);
  return base && readLook((await plan(items, pose, await figureKind(), base)).key);
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

const saveLook = (look: Look) => writeAtomic(dataPath("looks", look.key, "look.json"), JSON.stringify(look, null, 2) + "\n");

/** 記下這張圖也屬於這套搭配，歷史才能歸在同一組。 */
async function link(look: Look, outfit: string[]): Promise<Look> {
  if (look.outfits.some((o) => sameIds(o, outfit))) return look;
  const linked = { ...look, outfits: [...look.outfits, outfit] };
  await saveLook(linked);
  return linked;
}

export async function getOrCreateLook(items: Item[], pose: Pose, outfit = items.map((i) => i.id)): Promise<Look> {
  const cached = await findLook(items, pose);
  if (cached) return link(cached, outfit);
  const kind = await figureKind();
  const base = await ensureFigure(pose);
  const { refs, prompt, key } = await plan(items, pose, kind, base);
  return once(`look:${key}`, async () => {
    const started = Date.now();
    const { bytes, costUsd } = await generateImage(prompt, ASPECT[pose], [base, ...refs]);
    const look: Look = {
      key, pose, itemIds: items.map((i) => i.id), outfits: [outfit], model: IMAGE_MODEL, costUsd,
      tookMs: Date.now() - started, createdAt: new Date().toISOString(),
    };
    await writeAtomic(dataPath("looks", key, "image.img"), bytes);
    // look.json 最後寫：有它才算完成。
    await saveLook(look);
    return look;
  });
}

/** 正在生的和失敗的只記在記憶體；伺服器重開就回到「還沒生」，不會自動重跑。 */
const running = new Map<string, number>();
const failed = new Map<string, string>();
const runKey = (items: Item[], pose: Pose) => `${pose}:${items.map((i) => i.id).join(",")}`;

/** 三個姿勢各自的狀態，不花錢。 */
export async function readShots(ids: string[]): Promise<Shot[]> {
  const items = await loadOutfit(ids);
  return Promise.all(POSES.map(async (pose) => {
    // 先看有沒有在生、再查圖：反過來的話，剛好在中間完成時會被誤判成沒生過。
    const started = running.get(runKey(items, pose));
    const look = await findLook(items, pose);
    return {
      pose, look,
      elapsedMs: look || started === undefined ? null : Date.now() - started,
      error: look ? null : (failed.get(runKey(items, pose)) ?? null),
    };
  }));
}

/** 補齊三個姿勢裡還沒有的，立刻回傳；進度用 readShots 看。 */
export async function startShots(ids: string[]): Promise<Shot[]> {
  if (!hasKey()) throw new ApiError("還沒設定 OPENROUTER_API_KEY", 503);
  const items = await loadOutfit(ids);
  const outfit = [...new Set(ids)];
  const shots = await readShots(ids);
  await Promise.all(shots.map((s) => s.look && link(s.look, outfit)));

  // 從這裡到 running.set 都沒有 await，兩個請求同時進來也不會重複開跑。
  const todo = shots.filter((s) => !s.look && !running.has(runKey(items, s.pose)));
  for (const { pose } of todo) {
    const key = runKey(items, pose);
    running.set(key, Date.now());
    failed.delete(key);
    getOrCreateLook(items, pose, outfit)
      .catch((e) => {
        console.error(e);
        failed.set(key, e instanceof ApiError ? e.message : "生圖失敗，看伺服器紀錄");
      })
      .finally(() => running.delete(key));
  }
  return readShots(ids);
}
