import { describe, expect, it } from "vitest";
import { harmony, parseColor } from "../lib/color";
import { availableOptions, suggestPlan, type Plan } from "../lib/plan";
import { carryFor, recommend, warnings } from "../lib/recommend";
import { itemSchema, type Item, type Slot } from "../lib/schema";
import { isPast, PERIODS, summarize, localNow, type Weather } from "../lib/weather";

const item = (id: string, slot: Slot, colors: string[], temp: [number, number], pattern = "solid") =>
  itemSchema.parse({ id, slot, brand: null, name: null, label: id, addedAt: "", photos: [{ view: "front", file: "front", original: "x" }], style: { colors, temp, pattern } });
const closet = [
  item("ss-white", "jersey", ["#eeeeee", "#2338a0"], [15, 40], "block"),
  item("ss-green", "jersey", ["#1f463c"], [15, 40]),
  item("ls-orange", "jersey", ["#e4521b"], [2, 17]),
  item("shorts", "bottoms", ["#17171a"], [15, 40]),
  item("tights", "bottoms", ["#1a2340"], [-5, 15]),
  item("jacket", "jacket", ["#1b1c1f"], [-5, 13]),
  item("blue-socks", "socks", ["#1f4fd0"], [-5, 40]),
  item("red-socks", "socks", ["#d01f1f"], [-5, 40]),
  item("black-helmet", "helmet", ["#1e2022"], [-5, 40]),
];
const weather = (feels: number, more: Partial<Weather> = {}): Weather => ({ low: feels, high: feels, feels, rainChance: 0, rainMm: 0, gust: 10, ...more });
const ids = (o: { items: { id: string }[] }) => o.items.map((i) => i.id);

const AUTO = { longBottoms: null, longSleeves: null, jacket: null, gloves: null };
const suggest = (items: Item[], feels: number | null, below: Partial<Record<keyof typeof AUTO, number>> = {}) => suggestPlan(items, feels, { wearBelow: { ...AUTO, ...below } });
/** 照建議的類型配。 */
const auto = (items: Item[], w: Weather | null, bike?: string[]) => recommend(items, suggest(items, w?.feels ?? null), w, bike);
const gloves = [item("long-gloves", "gloves", ["#111111"], [-5, 11]), item("half-gloves", "gloves", ["#111111"], [11, 40])];

describe("建議穿哪種", () => {
  it("沒設偏好時照單品適溫；比衣櫃最冷還冷也建議穿風衣", () => {
    const all = [...closet, ...gloves];
    expect(suggest(all, 28)).toEqual({ top: "short", legs: "short", outer: "none", gloves: "short" });
    expect(suggest(all, 8)).toEqual({ top: "long", legs: "long", outer: "jacket", gloves: "long" });
    expect(suggest(all, -10).outer).toBe("jacket");
  });
  it("設了「低於幾度才穿」就照使用者的", () => {
    const all = [...closet, ...gloves];
    expect(suggest(all, 8, { longBottoms: 5 }).legs).toBe("short");
    expect(suggest(all, 4, { longBottoms: 5 }).legs).toBe("long");
    expect(suggest(all, 20, { gloves: 12 }).gloves).toBe("none");
    expect(suggest(all, 8, { gloves: 12 }).gloves).toBe("long");
    expect(suggest(all, 0, { jacket: 0 }).outer).toBe("none");
  });
  it("只有一種長度時就建議那一種，不管度數；空衣櫃不會壞", () => {
    expect(suggest(closet.filter((i) => i.id !== "tights"), 0, { longBottoms: 10 }).legs).toBe("short");
    expect(suggest([], 10)).toEqual({ top: "short", legs: "short", outer: "none", gloves: "none" });
  });
  it("只列衣櫃湊得出來的選項；標了長短就以標的為準", () => {
    expect(availableOptions(closet)).toEqual({ top: ["short", "long"], legs: ["short", "long"], outer: ["none", "jacket"], gloves: ["none"] });
    const summerLong = { ...item("thin", "jersey", ["#eeeeee"], [18, 35]), length: "long" as const };
    expect(availableOptions([summerLong]).top).toEqual(["long"]);
  });
});

describe("recommend", () => {
  it("只給符合所選類型的單品", () => {
    const plan: Plan = { top: "long", legs: "short", outer: "jacket", gloves: "none" };
    const outfits = recommend([...closet, ...gloves], plan, weather(8));
    expect(outfits.length).toBeGreaterThan(0);
    for (const o of outfits) {
      expect(ids(o)).toEqual(expect.arrayContaining(["ls-orange", "shorts", "jacket"]));
      expect(ids(o).join()).not.toContain("gloves");
    }
  });
  it("只有一件風衣時，換裡面的車衣湊出不同套", () => {
    const outfits = recommend(closet, { top: "short", legs: "short", outer: "jacket", gloves: "none" }, weather(12));
    expect(outfits).toHaveLength(2);
  });
  it("沒穿外層又會冷或下雨時，挑一件帶著；熱天和已經穿了就不用", () => {
    const carry = (w: Weather, outer: Plan["outer"] = "none") => {
      const plan: Plan = { top: "short", legs: "short", outer, gloves: "none" };
      return carryFor(closet, recommend(closet, plan, w)[0].items, plan, w)?.id;
    };
    expect(carry(weather(17))).toBe("jacket");
    expect(carry(weather(25, { rainChance: 80 }))).toBe("jacket");
    expect(carry(weather(28))).toBeUndefined();
    expect(carry(weather(10), "jacket")).toBeUndefined();
  });
  it("襪子挑和車衣呼應的顏色，並說得出理由", () => {
    const o = auto(closet, weather(28)).find((x) => ids(x).includes("ss-white"))!;
    expect(ids(o)).toContain("blue-socks");
    expect(o.reasons.join()).toContain("襪子");
  });
  it("暗酒紅和深藍不算同色，深藍上衣不算黑", () => {
    const [o] = auto([item("j", "jersey", ["#1b2550", "#4a2b30"], [15, 40]), item("p", "bottoms", ["#17171a", "#1a2340"], [15, 40]), item("h", "helmet", ["#1e2022"], [-5, 40])], null);
    expect(o.reasons.join()).not.toContain("酒紅");
    const [n] = auto([item("j", "jersey", ["#1b2550"], [15, 40]), item("p", "bottoms", ["#1a2340"], [15, 40]), item("h", "helmet", ["#1e2022"], [-5, 40])], null);
    expect(n.reasons.join()).not.toContain("安全帽");
  });
  it("有設定車色時，偏好同色系的上衣；沒設定就不提車", () => {
    const plain = auto(closet, weather(28)), matched = auto(closet, weather(28), ["#1f6f6b"]);
    expect(plain.flatMap((o) => o.reasons).join()).not.toContain("車架");
    expect(matched.flatMap((o) => o.reasons)).toContain("和車架同色系");
  });
  it("標了只存檔、沒標 style 的不推薦", () => {
    const outfits = auto(closet.map((i) => ({ ...i, archiveOnly: i.id === "ss-white" })), weather(28));
    expect(outfits.length).toBeGreaterThan(0);
    for (const o of outfits) expect(ids(o)).not.toContain("ss-white");
    expect(auto(closet.map((i) => ({ ...i, style: null })), null)).toEqual([]);
  });
  it("車衣夠多時，每套主角不同", () => {
    const heroes = auto(closet, null).map((o) => o.items.find((i) => i.slot === "jersey")!.id);
    expect(heroes.length).toBeGreaterThan(1);
    expect(new Set(heroes).size).toBe(heroes.length);
  });
});

it("同色系加分、紅配綠扣分、黑白都合", () => {
  const h = (a: string, b: string) => harmony(parseColor(a), parseColor(b));
  expect(h("#1f4fd0", "#2338a0")).toBe(1);
  expect(h("#d01f1f", "#1f9040")).toBeLessThan(0);
  expect(h("#111111", "#e4521b")).toBeGreaterThan(0);
});

describe("天氣時段", () => {
  const hours = Array.from({ length: 48 }, (_, i) => i);
  const forecast = { hourly: { time: hours.map(String), temperature_2m: hours, apparent_temperature: hours, precipitation_probability: hours, precipitation: hours.map(() => 0.5), wind_gusts_10m: hours } };
  it("八個時段；明天中午取明天的 11–13 點", () => {
    expect(PERIODS).toHaveLength(8);
    const noon = PERIODS.find((p) => p.name === "明天中午")!;
    expect(summarize(forecast, noon)).toMatchObject({ low: 35, high: 37, feels: 36, rainMm: 1.5 });
  });
  it("缺資料回 null，不當成 0 度", () => {
    expect(summarize({ hourly: { ...forecast.hourly, apparent_temperature: hours.map(() => null) } }, PERIODS[0])).toBeNull();
  });
  it("用設定的時區判斷過去的時段", () => {
    expect(localNow("Asia/Tokyo", new Date("2026-12-25T15:30:00Z"))).toEqual({ date: "2026-12-26", hour: 0 });
    expect(isPast(PERIODS[0], 11)).toBe(true);
    expect(isPast(PERIODS[0], 10)).toBe(false);
  });
});

it("下雨、強風、太冷會提醒", () => {
  expect(warnings(weather(3, { rainChance: 90, gust: 60 }))).toHaveLength(3);
  expect(warnings(weather(22))).toEqual([]);
});
