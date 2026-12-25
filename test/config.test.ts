import { mkdir, mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, expect, it, vi } from "vitest";
import { configSchema } from "../lib/config-schema";
import { guarded } from "../lib/guard";
import { parseCoordinates } from "../lib/places";
import { figurePrompt, lookPrompt, personFigurePrompt } from "../lib/prompts";

let dir: string, config: typeof import("../lib/config"), figures: typeof import("../lib/figures");
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "musette-"));
  vi.stubEnv("DATA_DIR", dir);
  config = await import("../lib/config");
  figures = await import("../lib/figures");
});

it("空資料夾也能用：沒有任何內建的地點或車", async () => {
  expect(await config.readConfig()).toEqual({ places: [], bike: { colors: [], paint: "" }, figure: { sex: "neutral", build: "slim" },
    preferences: { wearBelow: { longBottoms: null, longSleeves: null, jacket: null, gloves: null }, notes: "" } });
});

it("改體型會讓三張人台重生；只改地點或車色不會；舊人台留著", async () => {
  await mkdir(path.join(dir, "figures"));
  for (const p of ["stand-front", "stand-back", "ride-side"]) await writeFile(path.join(dir, "figures", `${p}.img`), p);
  const base = await config.readConfig();
  const place = { id: "a", name: "山上", lat: 1, lon: 2, elevation: 900, timezone: "Asia/Tokyo" };
  await figures.updateConfig({ ...base, places: [place], bike: { colors: ["#112233"], paint: "" } });
  expect(await figures.missingFigures()).toEqual([]);
  await figures.updateConfig({ ...base, places: [place], bike: { colors: [], paint: "red" } });
  expect(await figures.missingFigures()).toEqual(["ride-side"]);
  await figures.updateConfig({ ...base, figure: { sex: "female", build: "average" } });
  expect(await figures.missingFigures()).toHaveLength(3);
  expect(await readdir(path.join(dir, "figures", "old"))).toHaveLength(3);
});

it("人台提示詞跟著設定走，沒有車照就畫素黑車", () => {
  const c = configSchema.parse({ figure: { sex: "male", build: "broad" } });
  expect(figurePrompt("stand-front", false, c)).toContain("broad, heavier-set adult male cyclist");
  expect(figurePrompt("ride-side", false, c)).toContain("plain matte black");
  expect(figurePrompt("ride-side", true, c)).toContain("reference photos");
});

it("人物照底圖提示詞要保留本人樣貌；搭配提示詞分人台和真人兩種，人台字句不變", () => {
  const c = configSchema.parse({ bike: { paint: "matte black" } });
  expect(personFigurePrompt("stand-front", false, c)).toContain("face, hair, skin tone");
  expect(personFigurePrompt("ride-side", true, c)).toContain("matte black");
  const item = { slot: "jersey", label: "jersey" } as Parameters<typeof lookPrompt>[0][number];
  expect(lookPrompt([item])).toContain("Image 1 is a studio mannequin.");
  expect(lookPrompt([item], "person")).toContain("Keep everything else in image 1 unchanged: face, hair, skin tone");
});

it("認得地圖複製來的座標，擋掉壞的時區", () => {
  expect(parseCoordinates("45.0922, 6.0703")).toEqual({ lat: 45.0922, lon: 6.0703 });
  expect(parseCoordinates("120.5, 6")).toBeNull();
  expect(parseCoordinates("巴黎")).toBeNull();
  expect(configSchema.safeParse({ places: [{ id: "a", name: "x", lat: 0, lon: 0, elevation: 0, timezone: "Mars/Base" }] }).success).toBe(false);
});

it("別的網站代送的寫入請求會被擋", async () => {
  const handler = guarded(async () => new Response("ok"));
  const from = (site?: string) => handler(new Request("http://localhost/", { method: "POST", headers: site ? { "sec-fetch-site": site } : {} }));
  expect((await from("cross-site")).status).toBe(403);
  expect((await from("same-site")).status).toBe(403);
  expect((await from("same-origin")).status).toBe(200);
  expect((await from()).status).toBe(200);
});
