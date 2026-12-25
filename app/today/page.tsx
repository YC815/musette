import { cn } from "cn";
import Link from "next/link";
import { Board } from "@/components/board";
import { buttonVariants } from "@/components/ui/button";
import { readConfig } from "@/lib/config";
import { recommend, warnings } from "@/lib/recommend";
import { listItems } from "@/lib/store";
import { getForecast, isPast, localNow, PERIODS, summarize } from "@/lib/weather";

export const dynamic = "force-dynamic";

const ANY = "any";
const deg = (n: number) => `${Math.round(n)}°`;

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ place?: string; when?: string }> }) {
  const query = await searchParams;
  const { places, bike } = await readConfig();
  const place = places.find((p) => p.id === query.place) ?? places.at(0);
  const [items, forecast] = await Promise.all([listItems(), place ? getForecast(place) : null]);
  const { hour } = localNow(place?.timezone ?? "UTC");

  const periods = PERIODS.map((p) => ({ ...p, past: isPast(p, hour), weather: forecast && summarize(forecast, p) }));
  const period = query.when === ANY ? undefined : (periods.find((p) => p.id === query.when) ?? periods.find((p) => !p.past));
  const weather = period?.weather ?? null;
  const outfits = recommend(items, weather, bike.colors);
  const href = (next: { place?: string; when?: string }) => `/today?${new URLSearchParams({ ...(place && { place: place.id }), when: period?.id ?? ANY, ...next })}`;

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 pt-4 pb-5">
        <h1 className="text-3xl font-semibold">今天穿</h1>
        <nav aria-label="地點" className="flex flex-wrap gap-1">
          {places.map((p) => (
            <Link key={p.id} href={href({ place: p.id })} aria-current={p.id === place?.id ? "true" : undefined}
              className="rounded-full px-3 py-2 text-sm hover:bg-muted aria-[current]:bg-primary aria-[current]:text-primary-foreground">{p.name}</Link>
          ))}
        </nav>
      </div>

      {forecast ? (
        <nav aria-label="時段" className="grid grid-cols-4 gap-2 lg:grid-cols-8">
          {periods.map((p) => (
            <Link key={p.id} href={href({ when: p.id })} aria-current={p.id === period?.id ? "true" : undefined}
              className={cn("rounded-md bg-wall p-2 outline-offset-2 sm:p-3 aria-[current]:outline-3 aria-[current]:outline-signal", p.past && p.id !== period?.id && "bg-transparent text-muted-foreground")}>
              <span className="block text-sm whitespace-nowrap">{p.name}</span>
              {p.weather ? (
                <>
                  <span className="mt-1 block font-display text-3xl font-semibold tabular-nums">{deg((p.weather.low + p.weather.high) / 2)}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">體感 {deg(p.weather.feels)}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">{p.past ? "已過" : `雨 ${Math.round(p.weather.rainChance)}%`}</span>
                </>
              ) : <span className="mt-1 block text-sm text-muted-foreground">沒有資料</span>}
            </Link>
          ))}
        </nav>
      ) : (
        <p className="rounded-md bg-wall p-4 text-sm">
          {place ? "現在抓不到天氣，下面先只看配色推薦。" : <>還沒設定地點，下面先只看配色推薦。<Link href="/settings" className="underline underline-offset-4">加常騎的地點</Link></>}
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-2 pt-6 pb-6">
        <div className="max-w-prose">
          <p className="font-medium">
            {place && period && weather
              ? `${place.name}${period.name}，${deg(weather.low)} 到 ${deg(weather.high)}，陣風 ${Math.round(weather.gust)} 公里`
              : "不看天氣，只看配色"}
          </p>
          {weather && warnings(weather).map((w) => <p key={w} className="mt-1 text-sm">{w}</p>)}
        </div>
        {weather && <Link href={href({ when: ANY })} className="py-2 text-sm underline underline-offset-4">不看天氣，只看配色</Link>}
      </div>

      <ul className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
        {outfits.map((o) => {
          const ids = o.items.map((i) => i.id).join(",");
          // 建議帶著的外層也一起帶過去，預設先看沒穿的樣子。
          const fit = o.carry ? `/fit?ids=${ids},${o.carry.id}&outer=off&exact=1` : `/fit?ids=${ids}&exact=1`;
          const jacket = o.items.find((i) => i.slot === "jacket");
          const jersey = o.items.find((i) => i.slot === "jersey");
          const bottoms = o.items.find((i) => i.slot === "bottoms");
          return (
            <li key={ids} className="flex flex-col">
              <div className="relative aspect-[2/3] rounded-md bg-wall"><Board items={o.items} /></div>
              <h2 className="mt-3 font-medium text-pretty">{[jacket, jersey, bottoms].flatMap((i) => (i ? [i.name ?? i.label.split("，")[0]] : [])).join("＋")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{o.reasons.slice(0, 3).join("；")}</p>
              {o.carry && <p className="mt-1 text-sm">下坡帶著：{o.carry.brand} {o.carry.name ?? o.carry.label.split("，")[0]}</p>}
              <Link href={fit} className={cn(buttonVariants({ variant: "outline" }), "mt-3 h-11 self-start px-5")}>看上身圖</Link>
            </li>
          );
        })}
      </ul>
      {!outfits.length && <p className="text-sm text-muted-foreground">還沒有可以搭的單品，先入庫車衣和車褲。</p>}
      <p className="pt-12 text-xs text-muted-foreground">天氣資料：<a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></p>
    </main>
  );
}
