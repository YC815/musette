import { colorName, difference, harmony, hueGap, isNeutral, parseColor, type Color } from "./color";
import { poolFor, usable, type Plan, type Styled } from "./plan";
import { isOuter, type Item, type Slot } from "./schema";
import type { Weather } from "./weather";

export type Outfit = { items: Item[]; reasons: string[] };

const colorsOf = (i: Styled) => i.style.colors.map(parseColor);
const main = (i: Styled) => colorsOf(i)[0];
const ECHO = 0.13;

/** 有彩色的兩個色，色相和明暗都夠近才算「呼應」。暗色彼此距離本來就小，所以要另外看色相。 */
function echo(from: Styled, to: Styled): Color | null {
  return colorsOf(from).filter((c) => !isNeutral(c)).find((c) => colorsOf(to).some((t) => !isNeutral(t) && difference(c, t) < ECHO && hueGap(c, t) < 35)) ?? null;
}

type Pick = Partial<Record<Slot, Styled>>;

function judge(p: Pick & { bottoms: Styled; jersey: Styled }, bikeColors: Color[]): { score: number; reasons: string[] } {
  // 穿外套時看到的是外套，配色就以外套為準。
  const top = p.jacket ?? p.jersey;
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, reason?: string) => { score += points; if (reason && points > 0) reasons.push(reason); };

  const lower = main(p.bottoms);
  add(1.5 * harmony(main(top), lower));
  const topBottom = echo(top, p.bottoms);
  if (topBottom) add(0.6, `上下身都有${colorName(topBottom)}色`);
  const contrast = Math.abs(main(top).L - lower.L);
  add(Math.min(contrast, 0.5), contrast > 0.35 ? `${colorName(main(top))}配${colorName(lower)}，明暗分明` : undefined);
  if (top.brand && top.brand === p.bottoms.brand) add(0.4, `整套 ${top.brand}`);

  const bike = Math.max(...bikeColors.flatMap((b) => colorsOf(top).filter((c) => !isNeutral(c)).map((c) => harmony(b, c))), 0);
  add(0.6 * bike, bike === 1 ? "和車架同色系" : undefined);

  if (p.socks) {
    const withTop = echo(p.socks, top), withBottom = echo(p.socks, p.bottoms);
    if (withTop) add(1, `襪子呼應上衣的${colorName(withTop)}色`);
    else if (withBottom) add(0.7, `襪子接續車褲的${colorName(withBottom)}色`);
    else if (difference(main(p.socks), lower) < ECHO) add(0.6, "襪子和車褲同調，腿看起來更長");
    else if (difference(main(p.socks), main(top)) < ECHO) add(0.6, `襪子和上衣都是${colorName(main(top))}色`);
    else add(Math.min(...colorsOf(top).map((c) => harmony(main(p.socks!), c))) - 0.4);
    // 滿版圖案配花襪會搶戲。
    if (top.style.pattern !== "solid" && p.socks.style.pattern !== "solid" && !withTop) add(-0.6);
  }
  if (p.helmet && [top, p.bottoms].some((i) => isNeutral(main(i)) && difference(main(p.helmet!), main(i)) < ECHO)) add(0.4, `安全帽跟著${colorName(main(p.helmet))}色走`);
  if (p.vest) add(harmony(main(p.vest), main(p.jersey)));
  if (p.armwarmers) add(difference(main(p.armwarmers), main(p.jersey)) < 0.06 ? 0.5 : -3, "袖套和車衣同色，看起來像長袖");
  return { score, reasons };
}

/** 山路下坡風大，體感比預報低，這個溫度以下要多帶一件。 */
const DESCENT = 20;

/** 四套要有變化：主角重複扣最多，其他部位各扣一點。 */
const REPEAT: [Slot, number][] = [["jacket", 1], ["jersey", 0.6], ["bottoms", 0.35], ["socks", 0.35]];

/** 類型（長短袖、外層…）由 plan 決定，這裡只負責配色。 */
export function recommend(items: Item[], plan: Plan, weather: Weather | null, bikeColors: string[] = [], count = 4): Outfit[] {
  const bike = bikeColors.map(parseColor);
  const pool = poolFor(items, plan, weather?.feels ?? null);
  const optional = (list: Styled[]): (Styled | undefined)[] => (list.length ? list : [undefined]);

  const all: { pick: Pick & { jersey: Styled; bottoms: Styled }; score: number; reasons: string[] }[] = [];
  for (const outer of optional(pool.outer))
    for (const jersey of pool.jersey)
      for (const bottoms of pool.bottoms)
        for (const socks of optional(pool.socks))
          for (const helmet of optional(pool.helmet))
            for (const armwarmers of optional(pool.armwarmers)) {
              const pick = { ...(outer && { [outer.slot]: outer }), jersey, bottoms, socks, helmet, armwarmers };
              all.push({ pick, ...judge(pick, bike) });
            }

  const chosen: typeof all = [];
  const repeats = (o: (typeof all)[number]) =>
    REPEAT.reduce((sum, [slot, cost]) => sum + cost * chosen.filter((c) => o.pick[slot] && c.pick[slot]?.id === o.pick[slot].id).length, 0);
  const sameTop = (a: Pick, b: Pick) => a.jacket?.id === b.jacket?.id && a.jersey?.id === b.jersey?.id;
  while (chosen.length < count) {
    const next = all
      .filter((o) => !chosen.some((c) => sameTop(c.pick, o.pick)))
      .map((o) => ({ o, value: o.score - repeats(o) }))
      .reduce<{ o: (typeof all)[number]; value: number } | null>((best, x) => (best && best.value >= x.value ? best : x), null);
    if (!next) break;
    chosen.push(next.o);
  }
  return chosen.map(({ pick, reasons }) => ({ items: [...Object.values(pick).filter((i) => i !== undefined), ...pool.fixed], reasons }));
}

/** 沒穿外層、但下坡會冷或會下雨時，挑一件最搭車衣的帶著。 */
export function carryFor(items: Item[], outfit: Item[], plan: Plan, weather: Weather | null): Item | null {
  if (plan.outer !== "none" || !weather || (weather.feels >= DESCENT && weather.rainChance < 50)) return null;
  const jersey = usable(outfit).find((i) => i.slot === "jersey");
  const layers = usable(items).filter(isOuter);
  if (!jersey || !layers.length) return null;
  const match = (i: Styled) => harmony(main(i), main(jersey));
  return layers.reduce((best, i) => (match(i) > match(best) ? i : best));
}

export function warnings(w: Weather): string[] {
  return [
    w.rainChance >= 50 && `降雨機率 ${Math.round(w.rainChance)}%，路面會濕。衣櫃裡的風衣不保證防水`,
    w.gust >= 50 && `陣風到 ${Math.round(w.gust)} 公里，下坡小心側風`,
    w.feels < 5 && "體感低於 5 度，衣櫃裡最厚的組合可能還是不夠暖",
  ].filter((x): x is string => Boolean(x));
}
