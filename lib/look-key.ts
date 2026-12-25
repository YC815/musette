import { createHash } from "node:crypto";
import type { Pose } from "./schema";

export const sha = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

export type LookInputs = { pose: Pose; model: string; prompt: string; figureHash: string; refHashes: string[] };

/** 會影響畫面的輸入全部進鍵：任何一個變了就是新圖，都沒變就一定命中快取。 */
export const lookKey = (i: LookInputs) =>
  sha(JSON.stringify([i.pose, i.model, i.prompt, i.figureHash, i.refHashes])).slice(0, 20);
