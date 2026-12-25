import { z } from "zod";

export const IMAGE_MODEL = process.env.IMAGE_MODEL ?? "google/gemini-nano-banana-3";
export const hasKey = () => Boolean(process.env.OPENROUTER_API_KEY);

export class ImageError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const responseSchema = z.object({
  data: z.array(z.object({ b64_json: z.string() })).min(1),
  usage: z.object({ cost: z.number().nullish() }).nullish(),
});

const HINT: Record<number, string> = {
  401: "OPENROUTER_API_KEY 無效", 402: "OpenRouter 餘額不足", 429: "OpenRouter 流量限制，等一下再試",
};

/** 刻意不自動重試：每次呼叫都可能計費。 */
export async function generateImage(prompt: string, aspectRatio: string, refs: Uint8Array[], model = IMAGE_MODEL) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new ImageError("還沒設定 OPENROUTER_API_KEY", 503);
  const res = await fetch("https://openrouter.ai/api/v1/images", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(240_000),
    body: JSON.stringify({
      model, prompt, resolution: "1K", aspect_ratio: aspectRatio,
      ...(refs.length && {
        input_references: refs.map((r) => ({
          type: "image_url", image_url: { url: `data:image/jpeg;base64,${Buffer.from(r).toString("base64")}` },
        })),
      }),
    }),
  });
  if (!res.ok) throw new ImageError(HINT[res.status] ?? `生圖失敗（HTTP ${res.status}）`, 502);
  const { data, usage } = responseSchema.parse(await res.json());
  return { bytes: new Uint8Array(Buffer.from(data[0].b64_json, "base64")), costUsd: usage?.cost ?? null };
}
