"use client";

import { cn } from "cn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Board } from "@/components/board";
import { ItemPhoto } from "@/components/item-photo";
import { useLightbox } from "@/components/lightbox";
import { ShotCell } from "@/components/shot-cell";
import { Button, buttonVariants } from "@/components/ui/button";
import { outfitKey } from "@/lib/outfit";
import { ESSENTIAL, EXTRA, isOuter, SLOT_LABEL, SLOTS, type Item, type Pose, type Shot, type Slot } from "@/lib/schema";

type Picked = Partial<Record<Slot, string>>;
/** fresh：剛在眼前生好、還沒播過穿衣動畫的姿勢。 */
type Outfit = { shots: Shot[]; fresh: string[] };

const POLL_MS = 1500;
const pick = (items: Item[], ids: string[]): Picked => Object.fromEntries(items.filter((i) => ids.includes(i.id)).map((i) => [i.slot, i.id]));
/** 每次都會穿戴、又只有一件能選的部位直接勾好；買了第二件就不再自動勾。 */
const onlyChoices = (items: Item[]): Picked => Object.fromEntries(ESSENTIAL.flatMap((s) => {
  const usable = items.filter((i) => i.slot === s && !i.archiveOnly);
  return usable.length === 1 ? [[s, usable[0].id]] : [];
}));
const isBusy = (s: Shot) => s.elapsedMs !== null;

/** 只查圖和進度，不花錢。 */
async function fetchShots(ids: string): Promise<Shot[] | null> {
  const res = await fetch(`/api/looks?ids=${ids}`).catch(() => null);
  return res?.ok ? (await res.json()).shots : null;
}

export function Fitting({ items, saved, noFigure, initial, exact, outerOn: initialOuter, canGenerate, expectedMs, costUsd }: {
  items: Item[]; saved: string[]; noFigure: Pose[]; initial: string[]; exact: boolean; outerOn: boolean; canGenerate: boolean; expectedMs: number; costUsd: number;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<Picked>(() => ({ ...(exact ? {} : onlyChoices(items)), ...pick(items, initial) }));
  const [outerOn, setOuterOn] = useState(initialOuter);
  const [slot, setSlot] = useState<Slot>(() => ESSENTIAL.find((s) => !picked[s]) ?? "jersey");
  // 用整套的 id 當鍵；切換搭配或有穿／沒穿時，各自的進度都留著。
  const [outfits, setOutfits] = useState<Record<string, Outfit>>({});
  const [request, setRequest] = useState<{ key: string; error?: string } | null>(null);
  const [open, lightbox] = useLightbox();

  const byId = new Map(items.map((i) => [i.id, i]));
  const chosen = SLOTS.flatMap((s) => byId.get(picked[s] ?? "") ?? []);
  const bare = chosen.filter((i) => !isOuter(i));
  const outer = chosen.filter(isOuter);
  const worn = outerOn ? chosen : bare;
  const keyOf = (list: Item[]) => list.map((i) => i.id).join(",");
  const [allKey, bareKey, key] = [chosen, bare, worn].map(keyOf);

  const shots = outfits[key]?.shots ?? [];
  const missing = shots.filter((s) => !s.look && !isBusy(s)).length;
  // 新設定的人台還沒生過時，第一次要連人台一起付。
  const figures = shots.filter((s) => !s.look && !isBusy(s) && noFigure.includes(s.pose)).length;
  const busy = shots.filter(isBusy).length;
  const started = shots.some((s) => s.look || isBusy(s) || s.error);
  const complete = shots.length > 0 && shots.every((s) => s.look);
  const { core, outer: outerKey } = outfitKey(worn);
  const isSaved = saved.includes(`${core}|${outerKey}`);
  // 只有配件就生圖等於浪費錢，至少要有上衣和車褲。
  const dressed = worn.some((i) => i.slot === "jersey" || i.slot === "jacket") && worn.some((i) => i.slot === "bottoms");
  const starting = request?.key === key && !request.error;

  const receive = (k: string, next: Shot[]) =>
    setOutfits((all) => {
      const before = all[k];
      const dressed = next.filter((s) => s.look && before?.shots.some((b) => b.pose === s.pose && isBusy(b))).map((s) => s.pose);
      return { ...all, [k]: { shots: next, fresh: [...(before?.fresh ?? []), ...dressed] } };
    });

  // 有穿和沒穿兩個版本一起查，切換時才不用等。
  useEffect(() => {
    let stale = false;
    for (const k of new Set([allKey, bareKey])) if (k) fetchShots(k).then((next) => next && !stale && receive(k, next));
    return () => { stale = true; };
  }, [allKey, bareKey]);

  const pending = Object.entries(outfits).flatMap(([k, o]) => (o.shots.some(isBusy) ? [`${k}|${o.shots.filter(isBusy).length}`] : [])).join(";");
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => {
      for (const entry of pending.split(";")) {
        const [k, count] = entry.split("|");
        fetchShots(k).then((next) => {
          if (!next) return;
          receive(k, next);
          if (next.filter(isBusy).length < Number(count)) router.refresh();
        });
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [pending, router]);

  async function generate() {
    setRequest({ key });
    try {
      const res = await fetch("/api/looks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: worn.map((i) => i.id) }) });
      const body = await res.json();
      if (res.ok) {
        receive(key, body.shots);
        router.refresh();
      }
      setRequest(res.ok ? null : { key, error: body.error });
    } catch {
      setRequest({ key, error: "連不上伺服器，圖沒有開始生" });
    }
  }

  const steps = [...ESSENTIAL, ...EXTRA].filter((s) => picked[s] || items.some((i) => i.slot === s && !i.archiveOnly));
  const nextStep = steps.slice(steps.indexOf(slot) + 1).find((s) => !picked[s]);

  function choose(i: Item) {
    const removing = picked[i.slot] === i.id;
    setPicked((p) => ({ ...p, [i.slot]: removing ? undefined : i.id }));
    if (isOuter(i)) setOuterOn(true);
    // 第一次選才跳下一個；回頭換一件時留在原地，方便比較。
    if (!picked[i.slot] && nextStep) setSlot(nextStep);
  }

  const options = items.filter((i) => i.slot === slot && (!i.archiveOnly || picked[slot] === i.id));
  const outerName = outer.map((i) => SLOT_LABEL[i.slot]).join("＋");

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <h1 className="sr-only">新搭配</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="挑裝備" className="order-2 min-w-0 lg:order-1">
          <div role="group" aria-label="部位" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-6 sm:px-0">
            {steps.map((s) => {
              const item = byId.get(picked[s] ?? "");
              return (
                <button key={s} aria-pressed={slot === s} aria-label={`${SLOT_LABEL[s]}：${item ? (item.name ?? item.label) : "還沒選"}`} onClick={() => setSlot(s)}
                  className={cn("w-18 shrink-0 rounded-md border-2 p-1 text-xs transition-colors sm:w-auto", item ? "border-transparent bg-wall" : "border-dashed text-muted-foreground", slot === s && "border-solid border-primary")}>
                  <span className="relative grid aspect-square place-items-center">
                    {item ? <ItemPhoto key={item.id} item={item} className="absolute inset-0 size-full animate-in duration-300 fade-in zoom-in-75" /> : <span aria-hidden className="text-xl">＋</span>}
                  </span>
                  <span className="block py-0.5">{SLOT_LABEL[s]}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex min-h-11 items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{SLOT_LABEL[slot]}</h2>
            {nextStep && <Button variant="outline" className="h-11 px-4" onClick={() => setSlot(nextStep)}>{picked[slot] ? "下一個" : "跳過"}：{SLOT_LABEL[nextStep]}</Button>}
          </div>
          <ul key={slot} className="mt-3 grid animate-in grid-cols-3 gap-3 duration-200 fade-in slide-in-from-right-4 sm:grid-cols-4">
            {options.map((i) => (
              <li key={i.id}>
                <button aria-pressed={picked[i.slot] === i.id} onClick={() => choose(i)}
                  className="block w-full rounded-md text-left outline-offset-2 aria-pressed:outline-3 aria-pressed:outline-signal">
                  <ItemPhoto item={i} className="aspect-square w-full rounded-md bg-wall p-2" />
                  <span className="m-1 line-clamp-2 text-xs">{i.brand} {i.name ?? i.label}</span>
                </button>
              </li>
            ))}
          </ul>
          {!options.length && <p className="mt-4 text-sm text-muted-foreground">這個部位都標成只存檔了，到衣櫃可以改回來。</p>}
        </section>

        <section aria-label="預覽" className="order-1 min-w-0 lg:sticky lg:top-4 lg:order-2 lg:self-start">
          <div className="mb-3 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
            {outer.length > 0 && bare.length > 0 && (
              <div role="group" aria-label={outerName} className="flex rounded-full bg-muted p-1">
                {[true, false].map((on) => (
                  <button key={String(on)} aria-pressed={outerOn === on} onClick={() => setOuterOn(on)}
                    className="rounded-full px-4 py-2 text-sm transition-colors aria-pressed:bg-background aria-pressed:font-medium aria-pressed:shadow-sm">
                    {on ? `穿${outerName}` : "沒穿"}
                  </button>
                ))}
              </div>
            )}
            {(missing > 0 || busy > 0) && (
              <Button className="ml-auto h-11 px-5" onClick={generate} disabled={!canGenerate || !dressed || starting || missing === 0}>
                {!dressed ? "先挑車衣和車褲" : starting ? "開始中…" : missing === 0 ? `生圖中，剩 ${busy} 張` : `${started ? "補生" : "生"} ${missing} 張，約 $${((missing + figures) * costUsd).toFixed(2)}`}
              </Button>
            )}
            {complete && (isSaved
              ? <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "ml-auto h-11 px-5")}>已收進搭配集</Link>
              : <Button className="ml-auto h-11 px-5" onClick={generate} disabled={starting}>這些圖生過了，收進搭配集</Button>)}
          </div>
          {request?.key === key && request.error && <p role="alert" className="mb-3 text-sm text-destructive">{request.error}</p>}
          {figures > 0 && canGenerate && <p className="mb-3 text-sm text-muted-foreground">第一次會先生底圖，多 {figures} 張的錢；之後就不用了。</p>}
          {!canGenerate && <p className="mb-3 text-sm text-muted-foreground">在 .env.local 填 OPENROUTER_API_KEY 才能生圖。</p>}
          {!outerOn && !bare.some((i) => i.slot === "jersey") && outer.length > 0 && <p className="mb-3 text-sm text-muted-foreground">裡面還沒挑車衣，沒穿外套時上身會是空的。</p>}
          <p aria-live="polite" className="sr-only">{busy ? `生圖中，剩 ${busy} 張` : started ? "上身圖已完成" : ""}</p>

          {started ? (
            <div className="grid grid-cols-2 gap-3">
              {shots.map((s) => (
                <ShotCell key={s.pose} shot={s} items={worn} expectedMs={expectedMs} onOpen={open}
                  fresh={outfits[key].fresh.includes(s.pose)}
                  onDressed={() => setOutfits((all) => ({ ...all, [key]: { ...all[key], fresh: all[key].fresh.filter((p) => p !== s.pose) } }))}
                  className={s.pose === "ride-side" ? "col-span-2 aspect-[3/2]" : "aspect-[2/3]"} />
              ))}
            </div>
          ) : (
            <div className="grid place-items-center rounded-md bg-wall">
              <div className="relative aspect-[2/3] h-[38dvh] lg:h-[min(75dvh,48rem)] max-w-full">
                <Board items={worn} />
                {!worn.length && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">挑一件，這裡會先平鋪給你看</p>}
              </div>
            </div>
          )}
        </section>
      </div>

      {lightbox}
    </main>
  );
}
