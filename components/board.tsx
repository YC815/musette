import { ItemPhoto } from "@/components/item-photo";
import type { Item, Slot } from "@/lib/schema";

type Box = { left: number; top: number; width: number; height: number };

/** 平鋪預覽的位置（百分比）。每格都不重疊，一眼看得到全部單品。 */
const FIXED: [Slot, Box][] = [
  ["helmet", { left: 5, top: 2, width: 28, height: 13 }], ["glasses", { left: 38, top: 4, width: 26, height: 9 }], ["gloves", { left: 69, top: 2, width: 27, height: 13 }],
  ["bottoms", { left: 29, top: 54, width: 42, height: 44 }],
  ["baselayer", { left: 3, top: 55, width: 24, height: 19 }], ["armwarmers", { left: 73, top: 55, width: 24, height: 19 }],
  ["socks", { left: 3, top: 77, width: 24, height: 20 }], ["shoes", { left: 72, top: 78, width: 26, height: 18 }],
];
/** 上身的衣服並排，由外到內。 */
const TOPS: Slot[] = ["jacket", "vest", "jersey"];

function layout(items: Item[]): [Slot, Box][] {
  const tops = TOPS.filter((s) => items.some((i) => i.slot === s));
  const width = Math.min(66, 96 / tops.length);
  return [...tops.map((s, n): [Slot, Box] => [s, { left: 50 - (width * tops.length) / 2 + n * width, top: 16, width, height: 37 }]), ...FIXED];
}

/** 把一套去背照平鋪出來。外層要是 relative、2:3 的框。 */
export function Board({ items }: { items: Item[] }) {
  return layout(items).map(([slot, { left, top, width, height }]) => {
    const item = items.find((i) => i.slot === slot);
    return item && (
      <div key={slot} className="absolute p-[1%]" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}>
        <ItemPhoto item={item} className="size-full drop-shadow-sm" />
      </div>
    );
  });
}
