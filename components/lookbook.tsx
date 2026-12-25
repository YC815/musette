"use client";

import { cn } from "cn";
import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import { ItemPhoto } from "@/components/item-photo";
import { lookSrc } from "@/components/shot-cell";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { OutfitGroup, Version } from "@/lib/outfit";
import { nameOf, POSE_LABEL, POSES, SLOT_LABEL, SLOTS, type Look, type Pose } from "@/lib/schema";

const versionName = (v: Version) => (v.outer.length ? `穿${v.outer.map((i) => SLOT_LABEL[i.slot]).join("＋")}` : "沒穿外套");
const looksOf = (v: Version) => POSES.flatMap((p) => v.looks[p] ?? []);
const sorted = (v: Version) => SLOTS.flatMap((s) => v.items.filter((i) => i.slot === s));
const title = (v: Version) => (["jersey", "bottoms"] as const).flatMap((s) => v.items.filter((i) => i.slot === s)).map(nameOf).join("＋") || versionName(v);

/** 載入沒穿的版本時，把同組的外套也帶上，才能直接切換。 */
function fitHref(group: OutfitGroup, version: Version) {
  const full = version.outer.length ? version : (group.versions.find((v) => v.outer.length) ?? version);
  return `/fit?ids=${full.items.map((i) => i.id).join(",")}&exact=1${full === version ? "" : "&outer=off"}`;
}

function LookImage({ look, alt = "", className }: { look: Look; alt?: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={lookSrc(look)} alt={alt} className={className} />;
}

/** 卡片只有一個動作：打開。單品連結和版本切換都在視窗裡。 */
function OutfitCard({ group, onOpen }: { group: OutfitGroup; onOpen: () => void }) {
  const [version] = group.versions;
  const cover = version.looks["stand-front"] ?? looksOf(version)[0];
  return (
    <li>
      <button onClick={onOpen} aria-haspopup="dialog" className="group block w-full rounded-md text-left outline-offset-4">
        <span className="flex gap-1.5">
          <span className="relative block aspect-[2/3] min-w-0 flex-1 overflow-hidden rounded-md bg-wall transition-shadow group-hover:ring-2 group-hover:ring-primary">
            <LookImage look={cover} className={cn("absolute inset-0 size-full", cover.pose === "ride-side" ? "object-contain" : "object-cover")} />
          </span>
          <span aria-hidden className="flex w-10 shrink-0 flex-col gap-1">
            {sorted(version).map((i) => (
              <span key={i.id} className="relative block max-h-12 min-h-0 flex-1 rounded-sm bg-wall"><ItemPhoto item={i} className="absolute inset-0 size-full p-0.5" /></span>
            ))}
          </span>
        </span>
        <span className="mt-2 line-clamp-2 text-sm font-medium text-pretty">{title(version)}</span>
        {group.versions.length > 1 && <span className="block text-sm text-muted-foreground">{group.versions.map(versionName).join("、")}</span>}
      </button>
    </li>
  );
}

function OutfitDetail({ group }: { group: OutfitGroup }) {
  const [index, setIndex] = useState(0);
  const [pose, setPose] = useState<Pose>("stand-front");
  const version = group.versions[index];
  const looks = looksOf(version);
  // 換版本時，那個版本可能沒生過同一個姿勢。
  const look = version.looks[pose] ?? looks[0];

  function step(e: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    setPose(looks[(looks.indexOf(look) + by + looks.length) % looks.length].pose);
  }

  return (
    <div onKeyDown={step} className="grid min-h-0 grid-cols-[minmax(0,1fr)] md:h-[min(86dvh,52rem)] md:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-h-0 flex-col gap-3 bg-wall p-3">
        <div className="relative min-h-0 flex-1 max-md:h-[56dvh] max-md:flex-none">
          <LookImage key={look.key} look={look} alt={`${POSE_LABEL[look.pose]}上身圖`} className="absolute inset-0 size-full animate-in object-contain duration-200 fade-in" />
        </div>
        {looks.length > 1 && (
          <div role="group" aria-label="姿勢" className="flex justify-center gap-2">
            {looks.map((l) => (
              <button key={l.key} aria-pressed={l === look} onClick={() => setPose(l.pose)} className="rounded-md bg-background p-1 text-xs outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-signal">
                <LookImage look={l} className="h-14 w-20 rounded-sm object-contain" />
                <span className="mt-0.5 block">{POSE_LABEL[l.pose]}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-col p-5">
        <DialogTitle className="pr-12 text-xl leading-snug font-semibold text-pretty">{title(version)}</DialogTitle>
        {group.versions.length > 1 && (
          <div role="group" aria-label="版本" className="mt-3 flex flex-wrap gap-1">
            {group.versions.map((v, n) => (
              <button key={versionName(v) + n} aria-pressed={v === version} onClick={() => setIndex(n)}
                className="min-h-10 rounded-full bg-muted px-4 text-sm transition-colors aria-pressed:bg-primary aria-pressed:text-primary-foreground">{versionName(v)}</button>
            ))}
          </div>
        )}
        <ul aria-label="這套包含" className="-mx-2 mt-4 min-h-0 flex-1 md:overflow-y-auto">
          {sorted(version).map((i) => (
            <li key={i.id}>
              <Link href={`/items/${i.id}`} className="flex items-center gap-3 rounded-md px-2 py-1.5 -outline-offset-2 hover:bg-muted">
                <ItemPhoto item={i} className="size-12 shrink-0 rounded-sm bg-wall p-1" />
                <span className="min-w-0 text-sm">
                  <span className="block text-muted-foreground">{SLOT_LABEL[i.slot]}{i.brand && `・${i.brand}`}</span>
                  <span className="block truncate font-medium">{nameOf(i)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href={fitHref(group, version)} className={cn(buttonVariants(), "mt-4 h-11 w-full")}>換幾件再搭</Link>
      </div>
    </div>
  );
}

export function Lookbook({ groups }: { groups: OutfitGroup[] }) {
  // 關閉動畫播完前還要有內容，所以開關和內容分開記。
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const group = groups.find((g) => g.key === key);
  return (
    <>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
        {groups.map((g) => <OutfitCard key={g.key} group={g} onOpen={() => { setKey(g.key); setOpen(true); }} />)}
      </ul>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] max-w-[calc(100%-1.5rem)] gap-0 overflow-y-auto p-0 text-base sm:max-w-5xl md:overflow-hidden">
          {group && <OutfitDetail key={group.key} group={group} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
