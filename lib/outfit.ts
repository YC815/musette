import { isOuter, POSES, SLOTS, type Item, type Look, type Pose, type Slot, type View } from "./schema";

/** 拉上拉鍊的外層會完全遮住的部位。遮住的單品不送去生圖，也不算進快取鍵，換了它不會多花錢。 */
const HIDES: Partial<Record<Slot, Slot[]>> = {
  jacket: ["vest", "jersey", "baselayer", "armwarmers"],
  vest: ["baselayer"],
  jersey: ["baselayer"],
};

/** 依部位排序，每個部位只留一件，去掉看不見的。 */
export function visibleItems(items: Item[]): Item[] {
  const bySlot = new Map(items.map((i) => [i.slot, i]));
  const hidden = new Set([...bySlot.keys()].flatMap((s) => HIDES[s] ?? []));
  return SLOTS.flatMap((s) => (hidden.has(s) ? [] : (bySlot.get(s) ?? [])));
}

export type Version = { outer: Item[]; items: Item[]; looks: Partial<Record<Pose, Look>> };
export type OutfitGroup = { key: string; versions: Version[] };

const joinIds = (items: Item[]) => items.map((i) => i.id).join(",");
const withoutOuter = (items: Item[]) => items.filter((i) => !isOuter(i));

/** 脫掉外層後一樣就是同一套（core），穿不同外層是它的不同版本（outer）。 */
export function outfitKey(items: Item[]) {
  return { core: joinIds(visibleItems(withoutOuter(items))), outer: joinIds(visibleItems(items).filter(isOuter)) };
}

/** 把圖收成一套一組。looks 要新的在前。 */
export function groupLooks(looks: Look[], items: Item[]): OutfitGroup[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const resolve = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  const groups = new Map<string, Map<string, Version>>();
  const add = (look: Look, outfit: Item[]) => {
    const { core, outer } = outfitKey(outfit);
    const versions = groups.get(core) ?? new Map<string, Version>();
    const version = versions.get(outer) ?? { outer: visibleItems(outfit).filter(isOuter), items: outfit, looks: {} };
    version.looks[look.pose] ??= look;
    groups.set(core, versions.set(outer, version));
  };
  for (const look of looks) for (const ids of look.outfits.length ? look.outfits : [look.itemIds]) add(look, resolve(ids));

  // 風衣整件遮住裡面，所以同一張圖也適用於其他只差內搭的搭配。背心看得到車衣，圖不同，自然不會配到。
  const jacketLooks = looks.flatMap((look) => {
    const jacket = resolve(look.itemIds).find((i) => i.slot === "jacket");
    return jacket ? [{ look, jacket }] : [];
  });
  for (const versions of [...groups.values()]) {
    const inner = withoutOuter([...versions.values()][0].items);
    for (const { look, jacket } of jacketLooks) {
      const outfit = [jacket, ...inner];
      if (joinIds(visibleItems(outfit)) === look.itemIds.join(",")) add(look, outfit);
    }
  }
  return [...groups].map(([key, versions]) => ({ key, versions: [...versions.values()].sort((a, b) => a.outer.length - b.outer.length) }));
}

export const lookSrc = (l: Look) => `/media/looks/${l.key}/image.img`;

/** 看得到的單品完全一樣、已經生過的圖；正面優先。looks 要新的在前。 */
export function lookFor(outfit: Item[], looks: Look[]): Look | null {
  const ids = joinIds(visibleItems(outfit));
  const same = looks.filter((l) => l.itemIds.join(",") === ids);
  return POSES.flatMap((p) => same.find((l) => l.pose === p) ?? [])[0] ?? null;
}

const POSE_VIEW: Record<Pose, View> = { "stand-front": "front", "stand-back": "back", "ride-side": "side" };

/** 優先用和姿勢同方向的照片，沒有就用正面。 */
export const photoFor = (item: Item, pose: Pose) =>
  [POSE_VIEW[pose], "front"].flatMap((v) => item.photos.find((p) => p.view === v) ?? [])[0] ?? item.photos[0];
