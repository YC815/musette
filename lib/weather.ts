import { z } from "zod";
import type { Place } from "./config-schema";

const SPANS = [
  { id: "morning", name: "早上", from: 6, to: 10 },
  { id: "noon", name: "中午", from: 11, to: 13 },
  { id: "afternoon", name: "下午", from: 14, to: 17 },
  { id: "evening", name: "晚上", from: 18, to: 21 },
] as const;

export const PERIODS = (["今天", "明天"] as const).flatMap((day, d) =>
  SPANS.map((s) => ({ id: `${d === 0 ? "today" : "tomorrow"}-${s.id}`, name: `${day}${s.name}`, from: d * 24 + s.from, to: d * 24 + s.to })),
);
export type Period = (typeof PERIODS)[number];

const numbers = z.array(z.number().nullable());
const forecastSchema = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: numbers, apparent_temperature: numbers, precipitation_probability: numbers, precipitation: numbers, wind_gusts_10m: numbers,
  }),
});
export type Forecast = z.infer<typeof forecastSchema>;

export type Weather = { low: number; high: number; feels: number; rainChance: number; rainMm: number; gust: number };

/** 把逐時預報收成一個時段；缺資料就回 null，不用 0 充數。 */
export function summarize({ hourly }: Forecast, { from, to }: Pick<Period, "from" | "to">): Weather | null {
  const pick = (key: Exclude<keyof typeof hourly, "time">) => hourly[key].slice(from, to + 1).filter((v): v is number => v !== null);
  const temp = pick("temperature_2m"), feels = pick("apparent_temperature"), chance = pick("precipitation_probability"), rain = pick("precipitation"), gust = pick("wind_gusts_10m");
  if (![temp, feels, chance, rain, gust].every((v) => v.length)) return null;
  return {
    low: Math.min(...temp), high: Math.max(...temp),
    feels: feels.reduce((a, b) => a + b) / feels.length,
    rainChance: Math.max(...chance), rainMm: rain.reduce((a, b) => a + b), gust: Math.max(...gust),
  };
}

const TTL = 15 * 60_000;
const cache = new Map<string, { at: number; forecast: Forecast }>();

/** 抓不到就回 null，頁面照樣能推薦（不看天氣）。 */
export async function getForecast(place: Place): Promise<Forecast | null> {
  const { timezone } = place;
  const key = [place.lat, place.lon, place.elevation, timezone].join();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL && hit.forecast.hourly.time[0]?.startsWith(localNow(timezone).date)) return hit.forecast;
  const query = new URLSearchParams({
    latitude: String(place.lat), longitude: String(place.lon), elevation: String(place.elevation),
    hourly: "temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_gusts_10m",
    timezone, forecast_days: "2",
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const forecast = forecastSchema.parse(await res.json());
    cache.set(key, { at: Date.now(), forecast });
    return forecast;
  } catch (e) {
    console.error("天氣抓不到", e);
    return null;
  }
}

export function localNow(timezone: string, now = new Date()) {
  const [date, time] = now.toLocaleString("sv-SE", { timeZone: timezone }).split(" ");
  return { date, hour: Number(time.slice(0, 2)) };
}

export const isPast = (p: Period, hour: number) => p.to < hour;
