import { cn } from "cn";
import Link from "next/link";
import { Lookbook } from "@/components/lookbook";
import { buttonVariants } from "@/components/ui/button";
import { groupLooks } from "@/lib/outfit";
import { listItems, listLooks } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function LookbookPage() {
  const [items, looks] = await Promise.all([listItems(), listLooks()]);
  const groups = groupLooks(looks, items);
  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <h1 className="pt-4 pb-8 text-3xl font-semibold tabular-nums">{groups.length ? `${groups.length} 套搭配` : "搭配集"}</h1>
      {groups.length ? <Lookbook groups={groups} /> : (
        <div className="grid justify-items-start gap-4">
          <p className="max-w-prose">還沒有生過搭配。挑一套生圖，或先看今天的天氣適合穿什麼。</p>
          <div className="flex gap-3">
            <Link href="/fit" className={cn(buttonVariants(), "h-11 px-5")}>新搭配</Link>
            <Link href="/today" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}>今天穿</Link>
          </div>
        </div>
      )}
    </main>
  );
}
