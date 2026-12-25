import { addBikePhoto, listBikePhotos, listPersonPhotos, removeBikePhoto } from "@/lib/figures";
import { guarded } from "@/lib/guard";
import { MAX_BIKE_PHOTOS, MAX_TOTAL_PHOTOS } from "@/lib/photo-limits";

const MAX_BYTES = 40_000_000;

export const POST = guarded(async (request) => {
  const files = (await request.formData()).getAll("photos").filter((f): f is File => f instanceof File && f.size > 0 && f.size <= MAX_BYTES);
  if (!files.length) return Response.json({ error: "沒有收到照片，或超過 40 MB" }, { status: 400 });
  const [bike, people] = await Promise.all([listBikePhotos(), listPersonPhotos()]);
  if (bike.length + files.length > MAX_BIKE_PHOTOS) return Response.json({ error: `車的照片最多 ${MAX_BIKE_PHOTOS} 張` }, { status: 400 });
  if (bike.length + people.length + files.length > MAX_TOTAL_PHOTOS) return Response.json({ error: `人物和車的照片總共最多 ${MAX_TOTAL_PHOTOS} 張` }, { status: 400 });
  try {
    for (const f of files) await addBikePhoto(new Uint8Array(await f.arrayBuffer()));
  } catch (e) {
    console.error(e);
    const missing = (e as NodeJS.ErrnoException).code === "ENOENT";
    return Response.json({ error: missing ? "這台電腦沒有 ImageMagick，照片沒辦法轉檔" : "這張照片讀不出來" }, { status: missing ? 503 : 400 });
  }
  return Response.json({ photos: await listBikePhotos() });
});

export const DELETE = guarded(async (request) => {
  await removeBikePhoto(new URL(request.url).searchParams.get("name") ?? "");
  return Response.json({ photos: await listBikePhotos() });
});
