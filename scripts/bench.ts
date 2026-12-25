/** 同一套搭配讓多個模型各生一張，用來挑模型。會花錢。用法：pnpm bench <pose> <id,id,...> <model> [model...] */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ensureFigure } from "../lib/figures";
import { generateImage } from "../lib/openrouter";
import { photoFor, visibleItems } from "../lib/outfit";
import { ASPECT, lookPrompt } from "../lib/prompts";
import { POSES, type Item } from "../lib/schema";
import { itemDir, readItem } from "../lib/store";

async function main() {
  const [poseArg, ids, ...models] = process.argv.slice(2);
  const pose = POSES.find((p) => p === poseArg);
  if (!pose || !models.length) throw new Error("用法：pnpm bench <pose> <id,id> <model...>");

  const figure = await ensureFigure(pose);
  const items = visibleItems((await Promise.all(ids.split(",").map(readItem))).filter((i): i is Item => i !== null));
  const refs = await Promise.all(items.map((i) => readFile(path.join(itemDir(i.id), `${photoFor(i, pose).file}.ref.jpg`))));

  await mkdir(".cache/bench", { recursive: true });
  await Promise.all(models.map(async (model) => {
    const started = Date.now();
    try {
      const { bytes, costUsd } = await generateImage(lookPrompt(items), ASPECT[pose], [figure, ...refs], model);
      await writeFile(path.join(".cache/bench", `${pose}-${model.replace("/", "_")}.img`), bytes);
      console.log(`${model}\t$${costUsd}\t${((Date.now() - started) / 1000).toFixed(0)}s`);
    } catch (e) {
      console.log(`${model}\t失敗：${(e as Error).message}`);
    }
  }));
}

main().catch((e: Error) => { console.error(e.message); process.exit(1); });
