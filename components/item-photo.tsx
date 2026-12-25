import { cn } from "cn";
import type { Item } from "@/lib/schema";

/** 去背的實拍圖。圖在本機硬碟且已縮好，不需要 next/image。 */
export function ItemPhoto({ item, file, className }: { item: Item; file?: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/media/items/${item.id}/${file ?? item.photos[0].file}.cut.webp`} alt={item.label} loading="lazy" className={cn("object-contain", className)} />
  );
}
