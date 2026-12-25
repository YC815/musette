import { z } from "zod";

export const IMAGE_MODEL = process.env.IMAGE_MODEL ?? "google/gemini-nano-banana-3";
/** 配色只看文字描述和色碼，開源小模型就夠；實測比較見 docs/decisions.md。 */
export const TEXT_MODEL = process.env.TEXT_MODEL ?? "deepseek/deepseek-v4.1-flash-1214";
export const hasKey = () => Boolean(process.env.OPENROUTER_API_KEY);

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

const usageSchema = z.object({ cost: z.number().nullish() }).nullish();
const imageSchema = z.object({
  data: z.array(z.object({ b64_json: z.string() })).min(1),
  usage: usageSchema,
});
const chatSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
  usage: usageSchema,
});

const HINT: Record<number, string> = {
  401: "OPENROUTER_API_KEY 無效", 402: "OpenRouter 餘額不足", 429: "OpenRouter 流量限制，等一下再試",
};

/** 刻意不自動重試：每次呼叫都可能計費。 */
async function call(path: string, body: object, timeoutMs: number, action: string): Promise<unknown> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new ApiError("還沒設定 OPENROUTER_API_KEY", 503);
  const res = await fetch(`https://openrouter.ai/api/v1/${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify(body),
  }).catch((e) => {
    console.error(e);
    throw new ApiError(`${action}連不上 OpenRouter，或等太久`, 504);
  });
  if (!res.ok) throw new ApiError(HINT[res.status] ?? `${action}失敗（HTTP ${res.status}）`, 502);
  return res.json();
}

export async function generateImage(prompt: string, aspectRatio: string, refs: Uint8Array[], model = IMAGE_MODEL) {
  const { data, usage } = imageSchema.parse(await call("images", {
    model, prompt, resolution: "1K", aspect_ratio: aspectRatio,
    ...(refs.length && {
      input_references: refs.map((r) => ({
        type: "image_url", image_url: { url: `data:image/jpeg;base64,${Buffer.from(r).toString("base64")}` },
      })),
    }),
  }, 240_000, "生圖"));
  return { bytes: new Uint8Array(Buffer.from(data[0].b64_json, "base64")), costUsd: usage?.cost ?? null };
}

/** 要模型照 schema 回 JSON；回傳前再驗一次，不信任模型。 */
export async function generateJson<T extends z.ZodType>(prompt: string, schema: T, model = TEXT_MODEL, timeoutMs = 60_000): Promise<{ data: z.infer<T>; costUsd: number | null }> {
  const { choices, usage } = chatSchema.parse(await call("chat/completions", {
    model,
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_schema", json_schema: { name: "result", strict: true, schema: z.toJSONSchema(schema) } },
    // 配色不用推理；放著想會慢到逾時，花費也多好幾倍。
    reasoning: { enabled: false },
    provider: { require_parameters: true },
  }, timeoutMs, "AI 配色"));
  try {
    return { data: schema.parse(JSON.parse(choices[0].message.content ?? "")), costUsd: usage?.cost ?? null };
  } catch {
    throw new ApiError("AI 回的格式不對，再按一次", 502);
  }
}
