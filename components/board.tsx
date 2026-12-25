import { ItemPhoto } from "@/components/item-photo";
import type { Item, Slot } from "@/lib/schema";

/** 平鋪預覽的位置（百分比：左、上、寬、高）。陣列順序就是疊放順序。 */
const BOARD: [Slot, number, number, number, number][] = [
  ["baselayer", 2, 20, 24, 24], ["bottoms", 27, 42, 46, 46], ["jersey", 20, 13, 60, 38], ["vest", 24, 14, 52, 38],
  ["jacket", 18, 12, 64, 41], ["armwarmers", 76, 30, 22, 20], ["gloves", 2, 50, 24, 16], ["helmet", 34, 0, 32, 14],
  ["glasses", 70, 3, 26, 10], ["socks", 4, 72, 26, 20], ["shoes", 66, 78, 32, 18],
];

/** 把一套去背照平鋪出來。外層要是 relative、2:3 的框。 */
export function Board({ items }: { items: Item[] }) {
  return BOARD.map(([slot, left, top, width, height]) => {
    const item = items.find((i) => i.slot === slot);
    return item && (
      <div key={slot} className="absolute" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}>
        <ItemPhoto item={item} className="size-full drop-shadow-sm" />
      </div>
    );
  });
}
