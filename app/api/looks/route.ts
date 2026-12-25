import { z } from "zod";
import { readShots, startShots } from "@/lib/looks";
import { ImageError } from "@/lib/openrouter";
import { idSchema, type Shot } from "@/lib/schema";
import { guarded } from "@/lib/guard";

const input = z.object({ ids: z.array(idSchema).min(1).max(11) });

async function handle(raw: unknown, run: (ids: string[]) => Promise<Shot[]>) {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return Response.json({ error: "搭配資料格式不對" }, { status: 400 });
  try {
    return Response.json({ shots: await run(parsed.data.ids) });
  } catch (e) {
    if (e instanceof ImageError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "生圖失敗，看伺服器紀錄" }, { status: 500 });
  }
}

/** 查三個姿勢的圖和進度，不花錢。 */
export function GET(request: Request) {
  return handle({ ids: new URL(request.url).searchParams.get("ids")?.split(",") }, readShots);
}

/** 補齊三個姿勢，會花錢；立刻回傳，不等圖生完。 */
export const POST = guarded(async (request: Request) => {
  return handle(await request.json().catch(() => null), startShots);
});
