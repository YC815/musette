import { readFile } from "node:fs/promises";
import { dataPath } from "@/lib/store";

/** 只放行這幾種路徑；原始照片（含拍攝地點）不對外提供。 */
const SERVABLE = /^(items\/[a-z0-9-]+\/[a-z0-9-]+(\.cut\.webp|\.jpg)|looks\/[a-f0-9]+\/image\.img|figures\/[a-z-]+\.img|bike\/[a-z0-9-]+\.jpg|person\/[a-z0-9-]+\.jpg)$/;

const mime = (b: Buffer) => (b[0] === 0x89 ? "image/png" : b[0] === 0x52 ? "image/webp" : "image/jpeg");

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const rel = (await params).path.join("/");
  const body = SERVABLE.test(rel) ? await readFile(dataPath(rel)).catch(() => null) : null;
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: { "content-type": mime(body), "cache-control": "private, max-age=300", "x-content-type-options": "nosniff" },
  });
}
