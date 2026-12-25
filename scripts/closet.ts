/** AI agent 的入口。用法見 .claude/skills/ingest/SKILL.md。 */
import { execFile } from "node:child_process";
import { copyFile, mkdir, readFile, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { idSchema, itemSchema, SLOTS, VIEWS, type Item } from "../lib/schema";
import { dataPath, itemDir, listInbox, listItems, readItem, saveItem, writeAtomic } from "../lib/store";

const run = promisify(execFile);
const CUTOUT = ".cache/cutout";
const MAX_OFFICIAL_BYTES = 15_000_000;

const exists = (p: string) => stat(p).then(() => true, () => false);

async function mapLimit<T, R>(list: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) { const i = next++; out[i] = await fn(list[i]); }
  }));
  return out;
}

async function ensureCutout() {
  if (await exists(CUTOUT)) return;
  await mkdir(".cache", { recursive: true });
  await run("swiftc", ["-O", "scripts/cutout.swift", "-o", CUTOUT]);
}

/** 一張原圖 → 轉正縮圖 .jpg、去背 .cut.webp、白底生圖參考 .ref.jpg。 */
async function processPhoto(src: string, base: string) {
  await run("magick", [src, "-auto-orient", "-resize", "1600x1600>", "-strip", "-quality", "86", `${base}.jpg`]);
  const png = `${base}.tmp.png`;
  await run(CUTOUT, [`${base}.jpg`, png]);
  await run("magick", [png, "-resize", "1000x1000>", "-quality", "84", `${base}.cut.webp`]);
  await run("magick", [png, "-resize", "1000x1000>", "-background", "white", "-flatten", "-quality", "90", `${base}.ref.jpg`]);
  await rm(png);
}

const addSchema = z.object({
  id: idSchema,
  slot: z.enum(SLOTS),
  brand: z.string().nullable(),
  label: z.string(),
  notes: z.string().optional(),
  photos: z.array(z.object({ path: z.string(), view: z.enum(VIEWS) })).min(1),
});

async function add(input: z.infer<typeof addSchema>) {
  if (await readItem(input.id)) throw new Error(`${input.id} 已存在，改用 set`);
  const dir = itemDir(input.id);
  await mkdir(path.join(dir, "originals"), { recursive: true });
  const seen: Record<string, number> = {};
  const photos: Item["photos"] = [];
  for (const p of input.photos) {
    const n = (seen[p.view] = (seen[p.view] ?? 0) + 1);
    const file = n === 1 ? p.view : `${p.view}-${n}`;
    const original = path.basename(p.path);
    await processPhoto(p.path, path.join(dir, file));
    const kept = path.join(dir, "originals", original);
    const fromInbox = path.dirname(path.resolve(p.path)) === dataPath("inbox");
    await (fromInbox ? rename(p.path, kept) : copyFile(p.path, kept));
    photos.push({ view: p.view, file, original });
  }
  await saveItem(itemSchema.parse({ ...input, name: null, photos, addedAt: new Date().toISOString() }));
  return input.id;
}

const patchSchema = itemSchema
  .pick({ slot: true, brand: true, name: true, label: true, colorway: true, match: true, productUrl: true, notes: true, style: true, length: true, archiveOnly: true })
  .partial().strict();

async function mustRead(id: string) {
  const item = await readItem(id);
  if (!item) throw new Error(`找不到 ${id}`);
  return item;
}

async function set(id: string, json: string) {
  // partial() 仍會套用 default，只留使用者真的有給的欄位。
  const raw = JSON.parse(json) as Record<string, unknown>;
  const patch = Object.fromEntries(Object.entries(patchSchema.parse(raw)).filter(([k]) => k in raw));
  await saveItem({ ...(await mustRead(id)), ...patch });
}

async function official(id: string, imageUrl: string) {
  const item = await mustRead(id);
  if (imageUrl === "none") {
    await rm(path.join(itemDir(id), "official.jpg"), { force: true });
    return saveItem({ ...item, official: null });
  }
  if (new URL(imageUrl).protocol !== "https:") throw new Error("只接受 https 圖片網址");
  const res = await fetch(imageUrl, { signal: AbortSignal.timeout(30_000), headers: { "user-agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`下載失敗 HTTP ${res.status}`);
  if (!res.headers.get("content-type")?.startsWith("image/")) throw new Error("網址不是圖片");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_OFFICIAL_BYTES) throw new Error("圖片超過 15 MB");
  const raw = path.join(".cache", `official-${id}`);
  await writeAtomic(raw, bytes);
  await run("magick", [`${raw}[0]`, "-auto-orient", "-resize", "1200x1200>", "-background", "white", "-flatten", "-strip", "-quality", "86", path.join(itemDir(id), "official.jpg")]);
  await saveItem({ ...item, official: { file: "official.jpg", imageUrl } });
}

async function check() {
  const items = await listItems();
  const problems: string[] = [];
  for (const i of items) {
    const files = i.photos.flatMap((p) => [`${p.file}.jpg`, `${p.file}.cut.webp`, `${p.file}.ref.jpg`, `originals/${p.original}`]);
    if (i.official) files.push(i.official.file);
    for (const f of files) if (!(await exists(path.join(itemDir(i.id), f)))) problems.push(`${i.id} 缺 ${f}`);
  }
  const count = (m: Item["match"]) => items.filter((i) => i.match === m).length;
  console.log(`${items.length} 件；已確認 ${count("confirmed")}、大致吻合 ${count("likely")}、查不到 ${count("unknown")}、待查 ${count("pending")}；收件匣 ${(await listInbox()).length} 張`);
  const unstyled = items.filter((i) => !i.style).map((i) => i.id);
  if (unstyled.length) console.log(`還沒標顏色與適溫，不會被推薦：${unstyled.join("、")}`);
  if (problems.length) throw new Error(problems.join("\n"));
}

const commands: Record<string, (...a: string[]) => Promise<unknown>> = {
  async inbox() {
    const names = await listInbox();
    await mkdir(".cache/inbox", { recursive: true });
    await mapLimit(names, 6, async (n) => {
      const out = path.join(".cache/inbox", `${path.parse(n).name}.jpg`);
      await run("magick", [dataPath("inbox", n), "-auto-orient", "-resize", "1200x1200>", "-quality", "82", out]);
      console.log(`${dataPath("inbox", n)}\t預覽 ${out}`);
    });
    if (!names.length) console.log("收件匣是空的");
  },
  async add(file) {
    const list = z.array(addSchema).parse(JSON.parse(await readFile(file, "utf8")));
    await ensureCutout();
    const results = await mapLimit(list, 5, (x) => add(x).then((id) => `✓ ${id}`, (e: Error) => `✗ ${x.id}：${e.message}`));
    console.log(results.join("\n"));
    if (results.some((r) => r.startsWith("✗"))) process.exitCode = 1;
  },
  set, official, check,
  async list(filter) {
    for (const i of await listItems()) if (!filter || i.match === filter) console.log([i.id, i.slot, i.match, i.brand ?? "?", i.name ?? i.label].join("\t"));
  },
};

const [cmd, ...args] = process.argv.slice(2);
const fn = commands[cmd];
if (!fn) { console.error(`用法：pnpm closet <${Object.keys(commands).join("|")}>`); process.exit(2); }
fn(...args).catch((e: Error) => { console.error(e.message); process.exit(1); });
