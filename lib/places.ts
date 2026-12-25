import { z } from "zod";
import type { Place } from "./config-schema";

export type FoundPlace = Omit<Place, "id"> & { detail: string };

const searchSchema = z.object({
  results: z.array(z.object({
    name: z.string(), latitude: z.number(), longitude: z.number(), elevation: z.number().default(0), timezone: z.string().default("UTC"),
    country: z.string().optional(), admin1: z.string().optional(),
  })).default([]),
});
const pointSchema = z.object({ elevation: z.number(), timezone: z.string() });

/** 從地圖複製的「緯度, 經度」。 */
export function parseCoordinates(q: string): { lat: number; lon: number } | null {
  const m = q.match(/^(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const [lat, lon] = [Number(m[1]), Number(m[2])];
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

async function get(url: string) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** 地名或座標都可以；海拔和時區自動帶入。 */
export async function searchPlaces(q: string): Promise<FoundPlace[]> {
  const point = parseCoordinates(q);
  if (point) {
    const { elevation, timezone } = pointSchema.parse(await get(`https://api.open-meteo.com/v1/forecast?latitude=${point.lat}&longitude=${point.lon}&hourly=temperature_2m&forecast_days=1&timezone=auto`));
    return [{ name: "新地點", ...point, elevation: Math.round(elevation), timezone, detail: "座標" }];
  }
  const { results } = searchSchema.parse(await get(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: q, count: "6", language: "zh", format: "json" })}`));
  return results.map((r) => ({
    name: r.name.slice(0, 30), lat: r.latitude, lon: r.longitude, elevation: Math.round(r.elevation), timezone: r.timezone,
    detail: [r.admin1, r.country].filter(Boolean).join("，"),
  }));
}
