import { z } from "zod";
import { guarded } from "@/lib/guard";
import { ApiError } from "@/lib/openrouter";
import { PLAN, type Plan } from "@/lib/plan";
import { suggestOutfits } from "@/lib/stylist";

const option = <K extends keyof typeof PLAN>(key: K) => z.enum(Object.keys(PLAN[key].options) as [Plan[K], ...Plan[K][]]);
const input = z.object({
  plan: z.object({ top: option("top"), legs: option("legs"), outer: option("outer"), gloves: option("gloves") }),
  feels: z.number().nullable(),
});

/** 請 AI 配一批，會花錢。 */
export const POST = guarded(async (request) => {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "穿著類型格式不對" }, { status: 400 });
  try {
    return Response.json({ outfits: await suggestOutfits(parsed.data.plan as Plan, parsed.data.feels) });
  } catch (e) {
    if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "AI 配色失敗，看伺服器紀錄" }, { status: 500 });
  }
});
