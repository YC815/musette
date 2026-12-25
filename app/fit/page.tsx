import { Fitting } from "@/components/fitting";
import Link from "next/link";
import { missingFigures } from "@/lib/figures";
import { hasKey } from "@/lib/openrouter";
import { groupLooks } from "@/lib/outfit";
import { listItems, listLooks } from "@/lib/store";

export const dynamic = "force-dynamic";

/** 紀錄太少時中位數會亂跳，先用實測值。 */
const median = (values: number[], fallback: number) => (values.length < 6 ? fallback : values.sort((a, b) => a - b)[Math.floor(values.length / 2)]);

export default async function FitPage({ searchParams }: { searchParams: Promise<{ ids?: string; outer?: string; exact?: string }> }) {
  const [items, looks, noFigure, { ids, outer, exact }] = await Promise.all([listItems(), listLooks(), missingFigures(), searchParams]);
  if (!items.length)
    return (
      <main className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
        <h1 className="text-3xl font-semibold">衣櫃還是空的</h1>
        <p className="mt-3">先照<Link href="/" className="underline underline-offset-4">開始的步驟</Link>放照片、入庫，才有東西可以搭。</p>
      </main>
    );
  // 實測值：2026-12-25 五張 16–52 秒、每張約 $0.06。
  const expectedMs = median(looks.flatMap((l) => l.tookMs ?? []), 32_000);
  const costUsd = median(looks.flatMap((l) => l.costUsd ?? []), 0.06);
  const saved = groupLooks(looks, items).flatMap((g) => g.versions.map((v) => `${g.key}|${v.outer.map((i) => i.id).join(",")}`));
  return (
    <Fitting key={`${ids}|${outer}`} items={items} saved={saved} noFigure={noFigure} initial={ids?.split(",") ?? []} exact={exact === "1"} outerOn={outer !== "off"}
      canGenerate={hasKey()} expectedMs={expectedMs} costUsd={costUsd} />
  );
}
