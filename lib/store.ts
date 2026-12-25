import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { idSchema, itemSchema, lookSchema, type Item, type Look } from "./schema";

export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? "data");
export const dataPath = (...parts: string[]) => path.join(DATA_DIR, ...parts);
export const itemDir = (id: string) => dataPath("items", idSchema.parse(id));

const isMissing = (e: unknown) => (e as NodeJS.ErrnoException).code === "ENOENT";

async function listDir(dir: string): Promise<string[]> {
  try {
    return (await readdir(dir)).filter((n) => !n.startsWith(".")).sort();
  } catch (e) {
    if (isMissing(e)) return [];
    throw e;
  }
}

/** 先寫暫存檔再改名，網站不會讀到寫一半的檔案。 */
export async function writeAtomic(file: string, body: string | Uint8Array) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(tmp, body);
  await rename(tmp, file);
}

export async function readItem(id: string): Promise<Item | null> {
  try {
    return itemSchema.parse(JSON.parse(await readFile(path.join(itemDir(id), "item.json"), "utf8")));
  } catch (e) {
    if (isMissing(e)) return null;
    throw new Error(`items/${id}/item.json 壞掉：${(e as Error).message}`);
  }
}

export async function listItems(): Promise<Item[]> {
  const items = await Promise.all((await listDir(dataPath("items"))).map(readItem));
  return items.filter((i): i is Item => i !== null);
}

export const saveItem = (item: Item) =>
  writeAtomic(path.join(itemDir(item.id), "item.json"), JSON.stringify(itemSchema.parse(item), null, 2) + "\n");

export const listInbox = () => listDir(dataPath("inbox"));

export async function readLook(key: string): Promise<Look | null> {
  try {
    return lookSchema.parse(JSON.parse(await readFile(dataPath("looks", key, "look.json"), "utf8")));
  } catch (e) {
    if (isMissing(e)) return null;
    throw e;
  }
}

export async function listLooks(): Promise<Look[]> {
  const looks = await Promise.all((await listDir(dataPath("looks"))).map(readLook));
  return looks.filter((l): l is Look => l !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
