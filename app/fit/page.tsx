import { Fitting } from "@/components/fitting";
import { hasKey } from "@/lib/openrouter";
import { groupLooks } from "@/lib/outfit";
import { listItems, listLooks } from "@/lib/store";

export const dynamic = "force-dynamic";

/** 紀錄太少時中位數會亂跳，先用實測值。 */
const median = (values: number[], fallback: number) => (values.length < 6 ? fallback : values.sort((a, b) => a - b)[Math.floor(values.length / 2)]);

export default async function FitPage({ searchParams }: { searchParams: Promise<{ ids?: string; outer?: string; exact?: string }> }) {
  const [items, looks, { ids, outer, exact }] = await Promise.all([listItems(), listLooks(), searchParams]);
  // 實測值：2026-12-25 五張 16–52 秒、每張約 $0.06。
  const expectedMs = median(looks.flatMap((l) => l.tookMs ?? []), 32_000);
  const costUsd = median(looks.flatMap((l) => l.costUsd ?? []), 0.06);
  const saved = groupLooks(looks, items).flatMap((g) => g.versions.map((v) => `${g.key}|${v.outer.map((i) => i.id).join(",")}`));
  return (
    <Fitting key={`${ids}|${outer}`} items={items} saved={saved} initial={ids?.split(",") ?? []} exact={exact === "1"} outerOn={outer !== "off"}
      canGenerate={hasKey()} expectedMs={expectedMs} costUsd={costUsd} />
  );
}
