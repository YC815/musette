import { searchPlaces } from "@/lib/places";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80);
  if (!q) return Response.json({ error: "輸入地名或座標" }, { status: 400 });
  try {
    return Response.json({ places: await searchPlaces(q) });
  } catch (e) {
    console.error("地點查詢失敗", e);
    return Response.json({ error: "現在查不到地點，稍後再試" }, { status: 502 });
  }
}
