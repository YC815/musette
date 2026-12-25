"use client";

import { cn } from "cn";
import { ItemPhoto } from "@/components/item-photo";
import { POSE_LABEL, type Item, type Look, type Shot } from "@/lib/schema";

export const lookSrc = (l: Look) => `/media/looks/${l.key}/image.img`;

/** 進度是照過去的秒數估的：到平均時間約 80%，之後越走越慢，不會假裝快好了。 */
const progress = (elapsedMs: number, expectedMs: number) => 1 - Math.exp((-1.6 * elapsedMs) / expectedMs);

/** 輪播的間隔與一輪長度；動畫裡一件佔 15%，所以一輪最多 6 件不重疊。 */
const STEP = 2.4;
const MAX_CYCLE = 6;

export function ShotCell({ shot, items, expectedMs, fresh, onDressed, onOpen, className }: {
  shot: Shot; items: Item[]; expectedMs: number; fresh: boolean; onDressed: () => void; onOpen: (look: Look) => void; className?: string;
}) {
  const { pose, look, elapsedMs, error } = shot;
  const busy = elapsedMs !== null;
  const shown = items.slice(0, MAX_CYCLE);
  return (
    <figure className={cn("relative overflow-hidden rounded-md bg-wall", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/media/figures/${pose}.img`} alt="" className={cn("absolute inset-0 size-full object-cover transition-opacity duration-500", !busy && !look && "opacity-40")} />
      {look && (
        <button onClick={() => onOpen(look)} aria-label={`放大${POSE_LABEL[pose]}`} className="absolute inset-0 cursor-zoom-in">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={look.key} src={lookSrc(look)} alt={`${POSE_LABEL[pose]}上身圖`} onAnimationEnd={onDressed}
            className={cn("size-full object-cover", fresh ? "animate-dress" : "animate-in fade-in duration-300")} />
        </button>
      )}
      {busy && (
        <>
          <div aria-hidden className="absolute inset-0 animate-scan border-b-2 border-signal bg-linear-to-t from-signal/25 to-transparent to-30%" />
          <div aria-hidden className="absolute top-3 right-3 size-1/4 max-h-28 max-w-28">
            {shown.map((i, n) => (
              <div key={i.id} style={{ "--cycle": `${Math.max(shown.length, MAX_CYCLE + 0.7) * STEP}s`, animationDelay: `${n * STEP}s` } as React.CSSProperties}
                className="absolute inset-0 animate-cycle rounded-md bg-background p-1.5">
                <ItemPhoto item={i} className="size-full" />
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-background/85 px-3 py-2 text-xs tabular-nums">
            <p className="flex flex-wrap justify-between gap-x-2 whitespace-nowrap">
              <span>{POSE_LABEL[pose]}</span>
              <span>{Math.round(elapsedMs / 1000)} / 約 {Math.round(expectedMs / 1000)} 秒</span>
            </p>
            <div role="progressbar" aria-label={`${POSE_LABEL[pose]}生圖進度（估計）`} aria-valuenow={Math.round(progress(elapsedMs, expectedMs) * 100)} className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full origin-left bg-signal transition-transform duration-1500 ease-linear" style={{ transform: `scaleX(${progress(elapsedMs, expectedMs)})` }} />
            </div>
          </div>
        </>
      )}
      {!busy && !look && <figcaption className={cn("absolute inset-x-0 bottom-0 bg-background/85 px-3 py-2 text-xs", error && "text-destructive")}>{POSE_LABEL[pose]}：{error ?? "還沒生"}</figcaption>}
    </figure>
  );
}
