import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, expect, it, vi } from "vitest";

type Body = { model: string; prompt: string; aspect_ratio: string; input_references?: unknown[] };

const calls: Body[] = [];
let figures: typeof import("../lib/figures");

beforeAll(async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "musette-"));
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("OPENROUTER_API_KEY", "test");
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    calls.push(JSON.parse(init.body as string));
    return Response.json({ data: [{ b64_json: Buffer.from("fig").toString("base64") }], usage: { cost: 0.04 } });
  });
  await mkdir(path.join(dir, "person"), { recursive: true });
  await mkdir(path.join(dir, "bike"), { recursive: true });
  for (let i = 0; i < 20; i++) await writeFile(path.join(dir, "person", `p${String(i).padStart(2, "0")}.jpg`), `person-${i}`);
  for (let i = 0; i < 10; i++) await writeFile(path.join(dir, "bike", `b${i}.jpg`), `bike-${i}`);
  figures = await import("../lib/figures");
});

it("用人物照組裝三張底圖：正面先生，背面和騎乘參考正面，參考圖不超過 14 張，重按不重複付費", async () => {
  const started = await figures.startFigures();
  expect(started.every((s) => s.elapsedMs !== null)).toBe(true);
  await vi.waitFor(async () => {
    const status = await figures.readFigureStatus();
    expect(status.every((s) => s.ready && s.elapsedMs === null)).toBe(true);
  });
  const status = await figures.readFigureStatus();
  expect(status.every((s) => s.version !== null)).toBe(true);
  expect(calls).toHaveLength(3);

  const front = calls.find((c) => c.prompt.includes("facing the camera"));
  const back = calls.find((c) => c.prompt.includes("directly behind"));
  const ride = calls.find((c) => c.prompt.includes("Exact side view facing right"));
  expect(front?.input_references).toHaveLength(6);
  expect(front?.aspect_ratio).toBe("2:3");
  expect(back?.input_references).toHaveLength(7);
  expect(ride?.aspect_ratio).toBe("3:2");
  expect(ride?.input_references).toHaveLength(11);
  expect(calls.every((c) => (c.input_references?.length ?? 0) <= 14)).toBe(true);
  expect(ride?.prompt).toContain("bicycle reference photos");
  expect(front?.prompt).toContain("face, hair, skin tone");

  calls.length = 0;
  await figures.startFigures();
  await new Promise((r) => setTimeout(r, 20));
  expect(calls).toHaveLength(0);
});
