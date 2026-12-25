import { addBikePhoto, listBikePhotos, removeBikePhoto } from "@/lib/figures";
import { guarded } from "@/lib/guard";

const MAX_PHOTOS = 4;
const MAX_BYTES = 40_000_000;

export const POST = guarded(async (request) => {
  const files = (await request.formData()).getAll("photos").filter((f): f is File => f instanceof File && f.size > 0 && f.size <= MAX_BYTES);
  if (!files.length) return Response.json({ error: "沒有收到照片，或超過 40 MB" }, { status: 400 });
  if ((await listBikePhotos()).length + files.length > MAX_PHOTOS) return Response.json({ error: `車的照片最多 ${MAX_PHOTOS} 張` }, { status: 400 });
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
