"use client";

import { cn } from "cn";
import Link from "next/link";
import { useState } from "react";
import { ItemPhoto } from "@/components/item-photo";
import { useLightbox } from "@/components/lightbox";
import { lookSrc } from "@/components/shot-cell";
import { Button, buttonVariants } from "@/components/ui/button";
import type { OutfitGroup, Version } from "@/lib/outfit";
import { POSE_LABEL, POSES, SLOT_LABEL, SLOTS, type Item, type Look } from "@/lib/schema";

const shortName = (i: Item) => i.name ?? i.label.split("，")[0];
const versionName = (v: Version) => (v.outer.length ? `穿${v.outer.map((i) => [i.brand, SLOT_LABEL[i.slot]].filter(Boolean).join(" ")).join("＋")}` : "沒穿外套");
const looksOf = (v: Version) => POSES.flatMap((p) => v.looks[p] ?? []);
const title = (v: Version) => (["jersey", "bottoms"] as const).flatMap((s) => v.items.filter((i) => i.slot === s)).map(shortName).join("＋") || versionName(v);

/** 載入沒穿的版本時，把同組的外套也帶上，才能直接切換。 */
function fitHref(group: OutfitGroup, version: Version) {
  const full = version.outer.length ? version : (group.versions.find((v) => v.outer.length) ?? version);
  return `/fit?ids=${full.items.map((i) => i.id).join(",")}&exact=1${full === version ? "" : "&outer=off"}`;
}

/** 一欄小圖由上往下疊，高度跟旁邊的圖一樣；名稱留給滑鼠停留和螢幕閱讀器。 */
function ItemStrip({ version, className }: { version: Version; className?: string }) {
  const items = SLOTS.flatMap((s) => version.items.filter((i) => i.slot === s));
  return (
    <ul aria-label="這套包含" className={cn("flex w-10 shrink-0 flex-col gap-1", className)}>
      {items.map((i) => {
        const name = `${SLOT_LABEL[i.slot]}：${i.brand ?? ""} ${shortName(i)}`;
        return (
          <li key={i.id} className="relative max-h-12 min-h-0 flex-1">
            <Link href={`/items/${i.id}`} title={name} aria-label={name} className="absolute inset-0 rounded-sm bg-wall p-0.5 transition-transform hover:z-10 hover:scale-150">
              <ItemPhoto item={i} className="size-full" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function OutfitCard({ group, onOpen }: { group: OutfitGroup; onOpen: (l: Look) => void }) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const version = group.versions[index] ?? group.versions[0];
  const total = group.versions.reduce((n, v) => n + looksOf(v).length, 0);
  const cover = version.looks["stand-front"] ?? looksOf(version)[0];

  if (expanded)
    return (
      <li className="col-span-full grid animate-in gap-5 rounded-lg border p-4 duration-300 fade-in">
        {group.versions.map((v, n) => (
          <section key={versionName(v)} aria-label={versionName(v)}>
            <div className="mb-2 flex items-center gap-2">
              <h2 className="mr-auto text-sm">{versionName(v)}</h2>
              <Link href={fitHref(group, v)} className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-4")}>換幾件</Link>
              {n === 0 && <Button variant="outline" className="h-11 px-4" onClick={() => setExpanded(false)}>收起</Button>}
            </div>
            <div className="flex h-72 gap-2 overflow-x-auto sm:h-96">
              <ItemStrip version={v} />
              {looksOf(v).map((l) => (
                <button key={l.key} onClick={() => onOpen(l)} aria-label={`放大${POSE_LABEL[l.pose]}`} className="h-full shrink-0 cursor-zoom-in">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={lookSrc(l)} alt="" className="h-full max-w-none rounded-md bg-wall" />
                </button>
              ))}
            </div>
          </section>
        ))}
      </li>
    );

  return (
    <li className="flex gap-1.5">
      <div className="relative aspect-[2/3] min-w-0 flex-1 overflow-hidden rounded-md bg-wall">
        <button onClick={() => setExpanded(true)} aria-expanded={false} aria-label={`展開${title(version)}，共 ${total} 張`} className="group absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={cover.key} src={lookSrc(cover)} alt="" loading="lazy"
            className={cn("size-full animate-in duration-300 fade-in", cover.pose === "ride-side" ? "object-contain" : "object-cover")} />
          <span aria-hidden className="absolute top-2 right-2 rounded-full bg-background/90 px-2 py-0.5 text-xs tabular-nums">{total} 張</span>
        </button>
        {group.versions.length > 1 && (
          <div role="group" aria-label="版本" className="absolute inset-x-2 bottom-2 flex gap-1 overflow-x-auto">
            {group.versions.map((v, n) => (
              <button key={versionName(v)} aria-pressed={v === version} aria-label={versionName(v)} onClick={() => setIndex(n)}
                className="min-h-10 shrink-0 rounded-full bg-background/90 px-2 text-xs transition-colors sm:px-3 aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                {v.outer.length ? `穿${SLOT_LABEL[v.outer[0].slot].slice(0, 2)}` : "沒穿"}
              </button>
            ))}
          </div>
        )}
      </div>
      <ItemStrip version={version} />
    </li>
  );
}

export function Lookbook({ groups }: { groups: OutfitGroup[] }) {
  const [open, lightbox] = useLightbox();
  return (
    <>
      <ul className="grid grid-flow-dense grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-4">
        {groups.map((g) => <OutfitCard key={g.key} group={g} onOpen={open} />)}
      </ul>
      {lightbox}
    </>
  );
}
