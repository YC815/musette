import { colorName, difference, harmony, hueGap, isNeutral, parseColor, type Color } from "./color";
import type { Item, Slot } from "./schema";
import type { Weather } from "./weather";

type Styled = Item & { style: NonNullable<Item["style"]> };
export type Outfit = { items: Item[]; carry: Item | null; score: number; reasons: string[] };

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
  if (p.armwarmers) add(difference(main(p.armwarmers), main(p.jersey)) < 0.06 ? 0.5 : -3, "袖套和車衣同色，看起來像長袖");
  return { score, reasons };
}

/** 適溫範圍至少重疊 5 度，才算會一起穿。 */
const together = (x: Styled, y: Styled) => Math.min(x.style.temp[1], y.style.temp[1]) - Math.max(x.style.temp[0], y.style.temp[0]) >= 5;

const fits = (i: Styled, feels: number | null) => feels === null || (feels >= i.style.temp[0] && feels <= i.style.temp[1]);

/** 冷熱超出衣櫃範圍時，拿最接近的那幾件，不要整個部位空掉。 */
function wearable(all: Styled[], feels: number | null): Styled[] {
  const ok = all.filter((i) => fits(i, feels));
  if (ok.length || feels === null) return ok;
  const distance = (i: Styled) => Math.max(i.style.temp[0] - feels, feels - i.style.temp[1]);
  const nearest = Math.min(...all.map(distance));
  return all.filter((i) => distance(i) === nearest);
}

/** 山路下坡風大，體感比預報低，這個溫度以下要多帶一件。 */
const DESCENT = 20;

export function recommend(items: Item[], weather: Weather | null, bikeColors: string[] = [], count = 4): Outfit[] {
  const bike = bikeColors.map(parseColor);
  const styled = items.filter((i): i is Styled => i.style !== null && !i.archiveOnly);
  const feels = weather?.feels ?? null;
  const of = (slot: Slot) => styled.filter((i) => i.slot === slot);
  const wet = weather !== null && weather.rainChance >= 50;
  const optional = (list: Styled[]): (Styled | undefined)[] => (list.length ? list : [undefined]);

  const jackets = feels === null ? [undefined] : optional(of("jacket").filter((i) => fits(i, feels)));
  const base = feels === null ? undefined : of("baselayer").find((i) => fits(i, feels));
  const armwarmers = feels === null ? [] : of("armwarmers").filter((i) => fits(i, feels));

  const all: { pick: Pick & { jersey: Styled; bottoms: Styled }; score: number; reasons: string[] }[] = [];
  for (const jacket of jackets)
    for (const jersey of wearable(of("jersey"), feels))
      for (const bottoms of wearable(of("bottoms"), feels).filter((b) => feels !== null || together(b, jersey)))
        for (const socks of optional(of("socks")))
          for (const helmet of optional(of("helmet"))) {
            const pick = { jacket, jersey, bottoms, socks, helmet };
            all.push({ pick, ...judge(pick, bike) });
            const sleeves = jacket ? undefined : armwarmers.find((a) => difference(main(a), main(jersey)) < 0.06);
            if (sleeves) all.push({ pick: { ...pick, armwarmers: sleeves }, ...judge({ ...pick, armwarmers: sleeves }, bike) });
          }
  all.sort((a, b) => b.score - a.score);

  // 每套主角不同；車褲和襪子重複會扣分，免得四套只差一雙襪子。
  const chosen: typeof all = [];
  while (chosen.length < count) {
    const used = (slot: Slot, id?: string) => chosen.filter((c) => c.pick[slot]?.id === id).length;
    const next = all
      .filter((o) => !chosen.some((c) => (c.pick.jacket ?? c.pick.jersey).id === (o.pick.jacket ?? o.pick.jersey).id))
      .map((o) => ({ o, value: o.score - 0.35 * used("bottoms", o.pick.bottoms.id) - 0.35 * used("socks", o.pick.socks?.id) - 0.35 * used("jersey", o.pick.jersey.id) }))
      .reduce<{ o: (typeof all)[number]; value: number } | null>((best, x) => (best && best.value >= x.value ? best : x), null);
    if (!next) break;
    chosen.push(next.o);
  }

  const layers = [...of("jacket"), ...of("vest")];
  return chosen.map(({ pick, score, reasons }) => ({
    items: [...Object.values(pick).filter((i): i is Styled => Boolean(i)), ...[base, wearable(of("gloves"), feels).find((g) => feels !== null || together(g, pick.jersey)), of("glasses")[0], of("shoes")[0]].filter((i): i is Styled => Boolean(i))],
    carry: pick.jacket || feels === null || (feels >= DESCENT && !wet) || !layers.length
      ? null
      : layers.reduce((best, i) => (harmony(main(i), main(pick.jersey)) > harmony(main(best), main(pick.jersey)) ? i : best)),
    score, reasons,
  }));
}

export function warnings(w: Weather): string[] {
  return [
    w.rainChance >= 50 && `降雨機率 ${Math.round(w.rainChance)}%，路面會濕。衣櫃裡的風衣不保證防水`,
    w.gust >= 50 && `陣風到 ${Math.round(w.gust)} 公里，下坡小心側風`,
    w.feels < 5 && "體感低於 5 度，衣櫃裡最厚的組合可能還是不夠暖",
  ].filter((x): x is string => Boolean(x));
}
