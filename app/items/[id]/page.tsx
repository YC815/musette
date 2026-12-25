import { cn } from "cn";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArchiveToggle } from "@/components/archive-toggle";
import { ItemPhoto } from "@/components/item-photo";
import { buttonVariants } from "@/components/ui/button";
import { idSchema, SLOT_LABEL, type Item } from "@/lib/schema";
import { readItem } from "@/lib/store";

export const dynamic = "force-dynamic";

const MATCH: Record<Item["match"], string> = {
  pending: "AI 還沒查", confirmed: "已和官方圖對上", likely: "款式吻合，細節沒把握", unknown: "找不到原始商品",
};

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = idSchema.safeParse(id).success ? await readItem(id) : null;
  if (!item) notFound();

  return (
    <main className="mx-auto grid max-w-7xl gap-10 px-4 pt-4 pb-20 sm:px-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="grid gap-4 sm:grid-cols-2">
        {item.photos.map((p) => <ItemPhoto key={p.file} item={item} file={p.file} className="aspect-[4/5] w-full rounded-md bg-wall p-4" />)}
      </div>
      <div className="lg:sticky lg:top-6 lg:self-start">
        <p className="text-muted-foreground">{item.brand ?? "品牌不明"}</p>
        <h1 className="mt-1 text-3xl font-semibold text-balance">{item.name ?? item.label}</h1>
        <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted-foreground">部位</dt><dd>{SLOT_LABEL[item.slot]}</dd>
          {item.colorway && <><dt className="text-muted-foreground">配色</dt><dd>{item.colorway}</dd></>}
          <dt className="text-muted-foreground">外觀</dt><dd>{item.label}</dd>
          <dt className="text-muted-foreground">比對</dt><dd>{MATCH[item.match]}</dd>
          {item.archiveOnly && <><dt className="text-muted-foreground">用途</dt><dd>只存檔，不拿來搭配</dd></>}
          {item.notes && <><dt className="text-muted-foreground">備註</dt><dd>{item.notes}</dd></>}
        </dl>
        <div className="mt-6 flex flex-wrap gap-3">
          {!item.archiveOnly && <Link href={`/fit?ids=${item.id}`} className={cn(buttonVariants(), "h-11 px-5")}>拿去搭配</Link>}
          {item.productUrl && <a href={item.productUrl} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}>商品頁</a>}
          <ArchiveToggle id={item.id} archiveOnly={item.archiveOnly} />
        </div>
        {item.official && (
          <figure className="mt-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/media/items/${item.id}/${item.official.file}`} alt={`${item.name ?? item.label} 官方圖`} className="max-h-96 rounded-md" />
            <figcaption className="mt-2 text-sm text-muted-foreground">原始商品圖</figcaption>
          </figure>
        )}
      </div>
    </main>
  );
}
