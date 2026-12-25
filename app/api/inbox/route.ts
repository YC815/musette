import { stat } from "node:fs/promises";
import path from "node:path";
import { dataPath, listInbox, writeAtomic } from "@/lib/store";
import { guarded } from "@/lib/guard";

const ALLOWED = new Set([".heic", ".heif", ".jpg", ".jpeg", ".png", ".webp"]);
const MAX_BYTES = 40_000_000;

/** 只留檔名，去掉路徑與怪字元；撞名就加序號，不覆蓋。 */
async function freeName(raw: string) {
  const { name, ext } = path.parse(path.basename(raw));
  const base = name.replace(/[^\p{L}\p{N}_-]+/gu, "_") || "photo";
  for (let n = 1; ; n++) {
    const candidate = `${base}${n === 1 ? "" : `-${n}`}${ext.toLowerCase()}`;
    if (!(await stat(dataPath("inbox", candidate)).catch(() => null))) return candidate;
  }
}

export const POST = guarded(async (request: Request) => {
  const files = (await request.formData()).getAll("photos").filter((f): f is File => f instanceof File);
  const bad = files.find((f) => !ALLOWED.has(path.extname(f.name).toLowerCase()) || f.size > MAX_BYTES);
  if (!files.length || bad) return Response.json({ error: bad ? `${bad.name} 不是照片或超過 40 MB` : "沒有收到照片" }, { status: 400 });
  for (const f of files) await writeAtomic(dataPath("inbox", await freeName(f.name)), new Uint8Array(await f.arrayBuffer()));
  return Response.json({ count: (await listInbox()).length });
});
