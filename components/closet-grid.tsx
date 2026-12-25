"use client";

import { cn } from "cn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ItemPhoto } from "@/components/item-photo";
import { Button } from "@/components/ui/button";
import { SLOT_LABEL, type Item, type Slot } from "@/lib/schema";

export async function saveArchiveOnly(id: string, archiveOnly: boolean): Promise<string | null> {
  const res = await fetch(`/api/items/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ archiveOnly }) }).catch(() => null);
  return res?.ok ? null : "沒存到，再點一次";
}

/** 平常點了看單品；「標記」模式下點了就切換只存檔。 */
export function ClosetGrid({ groups }: { groups: { slot: Slot; items: Item[] }[] }) {
  const router = useRouter();
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 先改畫面再存；存失敗就退回伺服器的值。
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const isArchived = (i: Item) => local[i.id] ?? i.archiveOnly;

  async function mark(i: Item) {
    const next = !isArchived(i);
    setLocal((l) => ({ ...l, [i.id]: next }));
    const failed = await saveArchiveOnly(i.id, next);
    setError(failed);
    if (failed) setLocal((l) => ({ ...l, [i.id]: !next }));
    else router.refresh();
  }

  return (
    <>
      <div className="sticky top-0 z-10 -mx-4 flex items-center gap-2 bg-background px-4 py-2 sm:-mx-6 sm:px-6">
        <nav aria-label="分類" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {groups.map((g) => (
            <a key={g.slot} href={`#${g.slot}`} className="shrink-0 rounded-full px-3 py-2 text-sm hover:bg-muted">
              {SLOT_LABEL[g.slot]} <span className="text-muted-foreground tabular-nums">{g.items.length}</span>
            </a>
          ))}
        </nav>
        <Button variant={marking ? "default" : "outline"} aria-pressed={marking} className="h-11 px-4" onClick={() => setMarking(!marking)}>{marking ? "完成" : "標記只存檔"}</Button>
      </div>
      {marking && <p className="pt-3 text-sm">點一下不想拿來搭的，它會留在衣櫃，但不會被推薦，也不會出現在搭配頁。再點一次就恢復。</p>}
      {error && <p role="alert" className="pt-3 text-sm text-destructive">{error}</p>}
      {groups.map((g) => (
        <section key={g.slot} id={g.slot} className="scroll-mt-16 pt-8">
          <h2 className="mb-4 text-xl font-semibold">{SLOT_LABEL[g.slot]}</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {g.items.map((i) => {
              const archived = isArchived(i);
              const card = (
                <>
                  <span className="relative block rounded-md bg-wall">
                    <ItemPhoto item={i} className={cn("aspect-[4/5] w-full p-3 transition-opacity", archived && "opacity-35")} />
                    {archived && <span className="absolute top-2 left-2 rounded-full bg-background px-2.5 py-1 text-xs">只存檔</span>}
                  </span>
                  <span className="mt-2 block text-sm text-muted-foreground">{i.brand ?? "品牌不明"}</span>
                  <span className="block text-sm font-medium group-hover:underline">{i.name ?? i.label}</span>
                </>
              );
              return (
                <li key={i.id}>
                  {marking
                    ? <button aria-pressed={archived} onClick={() => mark(i)} className="block w-full rounded-md text-left outline-offset-4 outline-dashed outline-1 outline-border">{card}</button>
                    : <Link href={`/items/${i.id}`} className="group block">{card}</Link>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
