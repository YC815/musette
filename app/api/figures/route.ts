import { readFigureStatus, startFigures } from "@/lib/figures";
import { guarded } from "@/lib/guard";
import { ApiError } from "@/lib/openrouter";

export async function GET() {
  return Response.json({ figures: await readFigureStatus() });
}

/** 開始組裝三張底圖，會花錢；立刻回傳，進度用 GET 看。 */
export const POST = guarded(async (request) => {
  const body = (await request.json().catch(() => null)) as { force?: unknown } | null;
  try {
    return Response.json({ figures: await startFigures(body?.force === true) });
  } catch (e) {
    if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "組裝失敗，看伺服器紀錄" }, { status: 500 });
  }
});
