import type { Preferences } from "./config-schema";
import type { Item, Length, Slot } from "./schema";

export type Styled = Item & { style: NonNullable<Item["style"]> };

/** 先決定穿哪種，再挑哪一件。 */
export const PLAN = {
  top: { label: "上身", options: { short: "短袖", warmers: "短袖＋袖套", long: "長袖" } },
  legs: { label: "車褲", options: { short: "短褲", long: "長褲" } },
  outer: { label: "外層", options: { none: "不穿", vest: "背心", jacket: "風衣" } },
  gloves: { label: "手套", options: { none: "不戴", short: "半指", long: "長指" } },
} as const;
export type PlanKey = keyof typeof PLAN;
export type Plan = { [K in PlanKey]: keyof (typeof PLAN)[K]["options"] };
export const PLAN_KEYS = Object.keys(PLAN) as PlanKey[];

export const optionLabel = (key: PlanKey, value: string) => (PLAN[key].options as Record<string, string>)[value];

/** 標了顏色與適溫、又不是只存檔的，才拿來搭。 */
export const usable = (items: Item[]) => items.filter((i): i is Styled => i.style !== null && !i.archiveOnly);

/** 沒標長短的舊資料用適溫推：25 度還能穿的就是短的。 */
const lengthOf = (i: Styled): Length => i.length ?? (i.style.temp[1] >= 25 ? "short" : "long");

/** 離適溫範圍幾度；範圍內是 0。 */
const distance = (i: Styled, feels: number) => Math.max(i.style.temp[0] - feels, feels - i.style.temp[1], 0);

/** 冷熱超出範圍時，拿最接近的那幾件，不要整個部位空掉。 */
function nearest(list: Styled[], feels: number | null): Styled[] {
  if (feels === null) return list;
  const min = Math.min(...list.map((i) => distance(i, feels)));
  return list.filter((i) => distance(i, feels) === min);
}

/** 衣櫃裡湊得出來的選項，照 PLAN 的順序。 */
export function availableOptions(items: Item[]): { [K in PlanKey]: Plan[K][] } {
  const list = usable(items);
  const has = (slot: Slot, length?: Length) => list.some((i) => i.slot === slot && (!length || lengthOf(i) === length));
  const pick = <T extends string>(options: Record<T, boolean>) => (Object.keys(options) as T[]).filter((k) => options[k]);
  return {
    top: pick({ short: has("jersey", "short"), warmers: has("jersey", "short") && has("armwarmers"), long: has("jersey", "long") }),
    legs: pick({ short: has("bottoms", "short"), long: has("bottoms", "long") }),
    outer: pick({ none: true, vest: has("vest"), jacket: has("jacket") }),
    gloves: pick({ none: true, short: has("gloves", "short"), long: has("gloves", "long") }),
  };
}

/** 依體感溫度建議穿哪種。使用者設了「低於幾度才穿」就照他的，沒設才看單品適溫。 */
export function suggestPlan(items: Item[], feels: number | null, { wearBelow }: Pick<Preferences, "wearBelow">): Plan {
  const list = usable(items);
  const of = (slot: Slot) => list.filter((i) => i.slot === slot);
  const length = (slot: Slot, below: number | null): Length => {
    const gap = (l: Length) => Math.min(...of(slot).filter((i) => lengthOf(i) === l).map((i) => (feels === null ? 0 : distance(i, feels))));
    const [short, long] = [gap("short"), gap("long")];
    if (short === Infinity || long === Infinity) return short === Infinity && long !== Infinity ? "long" : "short";
    if (feels !== null && below !== null) return feels < below ? "long" : "short";
    return long < short ? "long" : "short";
  };
  const jacketBelow = wearBelow.jacket ?? Math.max(...of("jacket").map((i) => i.style.temp[1]));
  const noGloves = !of("gloves").length || (feels !== null && wearBelow.gloves !== null && feels >= wearBelow.gloves);
  return {
    top: length("jersey", wearBelow.longSleeves),
    legs: length("bottoms", wearBelow.longBottoms),
    outer: of("jacket").length && feels !== null && feels < jacketBelow ? "jacket" : "none",
    gloves: noGloves ? "none" : length("gloves", null),
  };
}

/** 符合類型的單品。fixed 是不影響配色、直接帶上的配件。 */
export function poolFor(items: Item[], plan: Plan, feels: number | null) {
  const list = usable(items);
  const of = (slot: Slot, length?: Length) => nearest(list.filter((i) => i.slot === slot && (!length || lengthOf(i) === length)), feels);
  const baselayer = feels === null ? undefined : list.find((i) => i.slot === "baselayer" && distance(i, feels) === 0);
  return {
    outer: plan.outer === "none" ? [] : of(plan.outer),
    jersey: of("jersey", plan.top === "long" ? "long" : "short"),
    armwarmers: plan.top === "warmers" ? of("armwarmers") : [],
    bottoms: of("bottoms", plan.legs),
    socks: of("socks"),
    helmet: of("helmet"),
    fixed: [baselayer, plan.gloves === "none" ? undefined : of("gloves", plan.gloves)[0], of("glasses")[0], of("shoes")[0]].filter((i) => i !== undefined),
  };
}
export type Pool = ReturnType<typeof poolFor>;
