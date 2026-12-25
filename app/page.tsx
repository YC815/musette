import { GettingStarted } from "@/components/getting-started";
import { Lookbook } from "@/components/lookbook";
import { readConfig } from "@/lib/config";
import { hasKey } from "@/lib/openrouter";
import { groupLooks } from "@/lib/outfit";
import { listInbox, listItems, listLooks } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function LookbookPage() {
  const [items, looks, inbox, config] = await Promise.all([listItems(), listLooks(), listInbox(), readConfig()]);
  const groups = groupLooks(looks, items);
  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
      <h1 className="pt-4 pb-8 text-3xl font-semibold tabular-nums">{groups.length ? `${groups.length} 套搭配` : "從這裡開始"}</h1>
      {groups.length ? <Lookbook groups={groups} /> : <GettingStarted photos={inbox.length} items={items.length} places={config.places.length} keyReady={hasKey()} />}
    </main>
  );
}
