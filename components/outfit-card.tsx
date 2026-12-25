import Link from "next/link";
import { Board } from "@/components/board";
import { nameOf, SLOT_LABEL, type Item } from "@/lib/schema";

/** 一套還沒生圖的搭配；整張卡點下去就是試穿。 */
export function OutfitCard({ items, carry, title, reason }: { items: Item[]; carry: Item | null; title?: string; reason: string }) {
  const ids = items.map((i) => i.id).join(",");
  const names = (["jacket", "vest", "jersey", "bottoms"] as const).flatMap((s) => items.filter((i) => i.slot === s)).map(nameOf).join("＋");
  return (
    // 建議帶著的外層也一起帶過去，預設先看沒穿的樣子。
    <Link href={carry ? `/fit?ids=${ids},${carry.id}&outer=off&exact=1` : `/fit?ids=${ids}&exact=1`} className="group block rounded-md outline-offset-4">
      <span className="relative block aspect-[2/3] overflow-hidden rounded-md bg-wall transition-shadow group-hover:ring-2 group-hover:ring-primary"><Board items={items} /></span>
      <span className="mt-3 block font-medium text-pretty">{title ?? names}</span>
      <span className="mt-1 block text-sm text-pretty text-muted-foreground">{reason}</span>
      {carry && <span className="mt-1 block text-sm text-pretty">下坡帶著{SLOT_LABEL[carry.slot]}：{nameOf(carry)}</span>}
      <span className="mt-2 inline-block text-sm underline underline-offset-4">試穿這套</span>
    </Link>
  );
}
