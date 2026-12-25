import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

const calls = vi.fn();
let looks: typeof import("../lib/looks");

beforeAll(async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "musette-"));
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("OPENROUTER_API_KEY", "test");
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    calls(JSON.parse(init.body as string));
    return Response.json({ data: [{ b64_json: Buffer.from("img").toString("base64") }], usage: { cost: 0.04 } });
  });
  for (const [id, slot] of [["a", "jersey"], ["b", "bottoms"], ["c", "baselayer"]]) {
    await mkdir(path.join(dir, "items", id), { recursive: true });
    await writeFile(path.join(dir, "items", id, "front.ref.jpg"), id);
    await writeFile(path.join(dir, "items", id, "item.json"), JSON.stringify({ id, slot, brand: null, name: null, label: id, addedAt: "", photos: [{ view: "front", file: "front", original: "x.heic" }] }));
  }
  looks = await import("../lib/looks");
});
beforeEach(() => calls.mockClear());

it("連點兩下只付一次；第二次直接用快取；被遮住的底層不影響快取", async () => {
  const outfit = await looks.loadOutfit(["a", "b"]);
  const [x, y] = await Promise.all([looks.getOrCreateLook(outfit, "stand-front"), looks.getOrCreateLook(outfit, "stand-front")]);
  expect(x.key).toBe(y.key);
  expect(calls).toHaveBeenCalledTimes(2); // 人台一次、搭配一次
  expect(calls.mock.calls[1][0].input_references).toHaveLength(3); // 人台＋車衣＋車褲

  calls.mockClear();
  expect((await looks.getOrCreateLook(await looks.loadOutfit(["b", "a", "c"]), "stand-front")).key).toBe(x.key);
  expect(calls).not.toHaveBeenCalled();
});

it("換一件就是新圖，但人台不重生", async () => {
  await looks.getOrCreateLook(await looks.loadOutfit(["a"]), "stand-front");
  expect(calls).toHaveBeenCalledTimes(1);
});

it("騎乘人台會帶上車子的照片，站姿不帶", async () => {
  await mkdir(path.join(process.env.DATA_DIR!, "bike"));
  await writeFile(path.join(process.env.DATA_DIR!, "bike", "1.jpg"), "bike");
  await looks.getOrCreateLook(await looks.loadOutfit(["a"]), "ride-side");
  expect(calls.mock.calls[0][0].input_references).toHaveLength(1);
  calls.mockClear();
  await looks.getOrCreateLook(await looks.loadOutfit(["a"]), "stand-back");
  expect(calls.mock.calls[0][0].input_references).toBeUndefined();
});

it("一次補齊三個姿勢；連按兩次不重複付費；失敗的那張可以單獨補", async () => {
  const done = async (ids: string[]) => {
    await vi.waitFor(async () => expect((await looks.readShots(ids)).every((s) => s.elapsedMs === null)).toBe(true));
    return looks.readShots(ids);
  };
  const [first] = await Promise.all([looks.startShots(["b"]), looks.startShots(["b"])]);
  expect(first).toHaveLength(3);
  expect((await done(["b"])).every((s) => s.look)).toBe(true);
  expect(calls).toHaveBeenCalledTimes(3);

  calls.mockClear();
  calls.mockImplementationOnce(() => { throw new Error("斷線"); });
  await looks.startShots(["a", "b", "c"]);
  const shots = await done(["a", "b", "c"]);
  expect(shots.filter((s) => s.error)).toHaveLength(1);
  calls.mockClear();
  await looks.startShots(["a", "b", "c"]);
  expect((await done(["a", "b", "c"])).every((s) => s.look && !s.error)).toBe(true);
  expect(calls).toHaveBeenCalledTimes(1);
});
