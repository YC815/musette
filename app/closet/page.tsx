import { ClosetGrid } from "@/components/closet-grid";
import { Upload } from "@/components/upload";
import type { Slot } from "@/lib/schema";
import { listInbox, listItems } from "@/lib/store";

export const dynamic = "force-dynamic";

/** 件數多、最常翻的放前面。 */
const ORDER: Slot[] = ["jersey", "bottoms", "jacket", "vest", "baselayer", "armwarmers", "socks", "gloves", "helmet", "glasses", "shoes"];

export const metadata = { title: "衣櫃｜Musette" };

export default async function Closet() {
  const [items, inbox] = await Promise.all([listItems(), listInbox()]);
  const groups = ORDER.map((slot) => ({ slot, items: items.filter((i) => i.slot === slot) })).filter((g) => g.items.length);

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pt-4 pb-5">
        <h1 className="text-3xl font-semibold tabular-nums">{items.length} 件裝備</h1>
        <Upload waiting={inbox.length} />
      </div>
      <ClosetGrid groups={groups} />
    </main>
  );
}
