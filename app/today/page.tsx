import { cn } from "cn";
import Link from "next/link";
import { AskStylist } from "@/components/ask-stylist";
import { OutfitCard } from "@/components/outfit-card";
import { readConfig } from "@/lib/config";
import { hasKey } from "@/lib/openrouter";
import { lookFor } from "@/lib/outfit";
import { availableOptions, optionLabel, PLAN, PLAN_KEYS, poolFor, suggestPlan, type Plan } from "@/lib/plan";
import { carryFor, recommend, warnings } from "@/lib/recommend";
import { listItems, listLooks } from "@/lib/store";
import { savedSuggestions } from "@/lib/stylist";
import { getForecast, isPast, localNow, PERIODS, summarize } from "@/lib/weather";

export const dynamic = "force-dynamic";
export const metadata = { title: "今天穿｜Musette" };

type Query = { place?: string; when?: string } & Partial<Record<keyof Plan, string>>;

const deg = (n: number) => `${Math.round(n)}°`;
const GRID = "grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4";

/** 「不穿、不戴」不必唸出來；每一項不拆行。 */
const describe = (plan: Plan) =>
  PLAN_KEYS.filter((k) => plan[k] !== "none").map((k, n) => (
    <span key={k} className="whitespace-nowrap">{n > 0 && "、"}{optionLabel(k, plan[k])}{k === "gloves" && "手套"}</span>
  ));

export default async function TodayPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const config = await readConfig();
  const place = config.places.find((p) => p.id === query.place) ?? config.places.at(0);
  const [items, looks, forecast] = await Promise.all([listItems(), listLooks(), place ? getForecast(place) : null]);
  const { hour } = localNow(place?.timezone ?? "UTC");

  const periods = PERIODS.filter((p) => !isPast(p, hour)).map((p) => ({ ...p, weather: forecast && summarize(forecast, p) }));
  const period = periods.find((p) => p.id === query.when) ?? periods[0];
  const { weather } = period;
  const feels = weather?.feels ?? null;

  const options = availableOptions(items);
  const suggested = suggestPlan(items, feels, config.preferences);
  // 網址上的選擇優先；衣櫃裡沒有的類型就退回建議。
  const plan = Object.fromEntries(PLAN_KEYS.map((k) => [k, (options[k] as string[]).includes(query[k] ?? "") ? query[k] : suggested[k]])) as Plan;
  const changed = PLAN_KEYS.some((k) => plan[k] !== suggested[k]);

  const where = { ...(place && { place: place.id }), when: period.id };
  const href = (next: Record<string, string>) => `/today?${new URLSearchParams({ ...where, ...next })}`;
  const choose = (next: Partial<Plan>) => href(Object.fromEntries(Object.entries({ ...plan, ...next }).filter(([k, v]) => v !== suggested[k as keyof Plan])));

  const { fixed } = poolFor(items, plan, feels);
  const byId = new Map(items.map((i) => [i.id, i]));
  const picks = (await savedSuggestions(items, plan, feels, config)).map((s) => ({ ...s, items: [...s.ids.flatMap((id) => byId.get(id) ?? []), ...fixed] }));
  const outfits = recommend(items, plan, weather, config.bike.colors);
  const rules = (
    <ul className={GRID}>
      {outfits.map((o) => <li key={o.items.map((i) => i.id).join()}><OutfitCard items={o.items} look={lookFor(o.items, looks)} carry={carryFor(items, o.items, plan, weather)} reason={o.reasons.slice(0, 2).join("；")} /></li>)}
    </ul>
  );

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-4 pb-4">
        <h1 className="text-3xl font-semibold">今天穿</h1>
        <nav aria-label="地點" className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 py-1">
          {config.places.map((p) => (
            <Link key={p.id} href={`/today?${new URLSearchParams({ place: p.id, when: period.id })}`} scroll={false} aria-current={p.id === place?.id ? "true" : undefined}
              className="grid min-h-11 shrink-0 place-items-center rounded-full px-4 text-sm hover:bg-muted aria-[current]:bg-primary aria-[current]:text-primary-foreground">{p.name}</Link>
          ))}
        </nav>
      </div>

      {forecast ? (
        <nav aria-label="時段" className="-mx-4 flex gap-1 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
          {periods.map((p) => (
            <Link key={p.id} href={href({ when: p.id })} scroll={false} aria-current={p.id === period.id ? "true" : undefined}
              className="min-w-24 flex-1 border-b-3 border-transparent px-3 pt-2 pb-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground aria-[current]:border-signal aria-[current]:text-foreground">
              <span className="block whitespace-nowrap">{p.name}</span>
              <span className="block whitespace-nowrap tabular-nums">
                <span className="font-display text-2xl font-semibold">{p.weather ? deg((p.weather.low + p.weather.high) / 2) : "–"}</span>
                {p.weather && <span className="ml-2 text-xs">雨 {Math.round(p.weather.rainChance)}%</span>}
              </span>
            </Link>
          ))}
        </nav>
      ) : (
        <p className="rounded-md bg-wall p-4 text-sm">
          {place ? "現在抓不到天氣，先自己選要穿哪種。" : <>還沒設定地點，先自己選要穿哪種。<Link href="/settings" className="underline underline-offset-4">加常騎的地點</Link></>}
        </p>
      )}

      <section aria-labelledby="kind" className="pt-6">
        <h2 id="kind" className="text-2xl font-semibold text-pretty">{weather ? <>體感 {deg(weather.feels)}，建議{describe(suggested)}</> : "選要穿哪種"}</h2>
        {weather && warnings(weather).map((w) => <p key={w} className="mt-1 text-sm text-pretty">{w}</p>)}
        <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-4">
          {PLAN_KEYS.filter((k) => options[k].length > 1).map((k) => (
            <div key={k} role="group" aria-label={PLAN[k].label}>
              <p className="mb-1.5 text-sm text-muted-foreground">{PLAN[k].label}</p>
              <div className="inline-flex rounded-full bg-muted p-1">
                {(options[k] as string[]).map((v) => (
                  <Link key={v} href={choose({ [k]: v })} scroll={false} replace aria-current={plan[k] === v ? "true" : undefined}
                    className="grid min-h-10 place-items-center rounded-full px-4 text-sm whitespace-nowrap transition-colors hover:bg-background/60 aria-[current]:bg-primary aria-[current]:text-primary-foreground">
                    {optionLabel(k, v)}
                  </Link>
                ))}
              </div>
            </div>
          ))}
          {changed && <Link href={href({})} scroll={false} replace className="py-3 text-sm underline underline-offset-4">改回建議</Link>}
        </div>
      </section>

      <section aria-labelledby="pick" className="pt-10">
        <div className="mb-5 flex min-h-11 flex-wrap items-center justify-between gap-3">
          <h2 id="pick" className="text-2xl font-semibold">{picks.length ? "AI 配的" : "挑一套"}</h2>
          {outfits.length > 0 && hasKey() && <AskStylist key={JSON.stringify([plan, where])} plan={plan} feels={feels} again={picks.length > 0} />}
        </div>
        {!outfits.length && <p className="text-sm text-muted-foreground">衣櫃裡還沒有可以搭的車衣和車褲，先入庫再回來。</p>}
        {picks.length > 0 ? (
          <>
            <ul className={GRID}>
              {picks.map((p) => <li key={p.ids.join()}><OutfitCard items={p.items} look={lookFor(p.items, looks)} carry={carryFor(items, p.items, plan, weather)} title={p.title} reason={p.reason} /></li>)}
            </ul>
            <details className="mt-12 border-t pt-4">
              <summary className="cursor-pointer py-2 text-sm">不用 AI 的配法（{outfits.length} 套）</summary>
              <div className="pt-4">{rules}</div>
            </details>
          </>
        ) : rules}
      </section>

      <p className={cn("pt-12 text-xs text-muted-foreground", !forecast && "hidden")}>天氣資料：<a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></p>
    </main>
  );
}
