import { mkdir, mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { Plan } from "../lib/plan";
import { itemSchema, type Slot } from "../lib/schema";

const plan: Plan = { top: "short", legs: "short", outer: "none", gloves: "none" };
let dir: string, stylist: typeof import("../lib/stylist"), store: typeof import("../lib/store"), config: typeof import("../lib/config");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "musette-"));
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("OPENROUTER_API_KEY", "test");
  [stylist, store, config] = await Promise.all([import("../lib/stylist"), import("../lib/store"), import("../lib/config")]);
  const add = async (id: string, slot: Slot) => {
    await mkdir(path.join(dir, "items", id), { recursive: true });
    const item = itemSchema.parse({ id, slot, brand: null, name: null, label: id, addedAt: "", photos: [{ view: "front", file: "front", original: "x" }], style: { colors: ["#111111"], pattern: "solid", temp: [15, 40] } });
    await writeFile(path.join(dir, "items", id, "item.json"), JSON.stringify(item));
  };
  await Promise.all([add("red", "jersey"), add("blue", "jersey"), add("bibs", "bottoms")]);
});
afterEach(() => vi.unstubAllGlobals());

const reply = (...jerseys: string[]) => {
  const outfits = jerseys.map((jersey) => ({ pick: { jersey, bottoms: "bibs" }, title: jersey, reason: "好看" }));
  const fetch = vi.fn(async (url: string, init: RequestInit) => { void url; void init; return Response.json({ choices: [{ message: { content: JSON.stringify({ outfits }) } }], usage: { cost: 0.0003 } }); });
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const saved = async () => stylist.savedSuggestions(await store.listItems(), plan, 25, await config.readConfig());

it("挑到清單外的單品就整批不收，也不存檔", async () => {
  reply("someone-elses");
  await expect(stylist.suggestOutfits(plan, 25)).rejects.toThrow("格式不對");
  expect(await saved()).toEqual([]);
});

it("連按兩下只付一次；存起來，天氣小變動還在；再配一批時避開舊的、去掉重複", async () => {
  const first = reply("red", "red");
  await Promise.all([stylist.suggestOutfits(plan, 25), stylist.suggestOutfits(plan, 25)]);
  expect(first).toHaveBeenCalledTimes(1);
  expect((await saved()).map((s) => s.ids)).toEqual([["red", "bibs"]]);

  const second = reply("red", "blue");
  await stylist.suggestOutfits(plan, 27);
  expect(String(second.mock.calls[0][1].body)).toContain("- red、bibs");
  expect((await saved()).map((s) => s.title)).toEqual(["blue", "red"]);
  expect(await readdir(path.join(dir, "suggestions"))).toHaveLength(1);
});

it("改了偏好就重新配，偏好會寫進提示詞", async () => {
  const c = await config.readConfig();
  await config.writeConfig({ ...c, preferences: { ...c.preferences, notes: "喜歡深色" } });
  expect(await saved()).toEqual([]);
  const fetch = reply("red");
  await stylist.suggestOutfits(plan, 25);
  expect(String(fetch.mock.calls[0][1].body)).toContain("喜歡深色");
});

it("湊不出一套就不呼叫 AI", async () => {
  const fetch = reply("red");
  await expect(stylist.suggestOutfits({ ...plan, legs: "long" }, 25)).rejects.toThrow("湊不出");
  expect(fetch).not.toHaveBeenCalled();
});
