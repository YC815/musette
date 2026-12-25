"use client";

import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";

const PAGES = [["/", "搭配集"], ["/today", "今天穿"], ["/closet", "衣櫃"], ["/settings", "設定"]] as const;

export function Nav() {
  const path = usePathname();
  return (
    <>
      <nav className="flex gap-4 text-sm whitespace-nowrap sm:gap-5">
        {PAGES.map(([href, name]) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
            className="py-2 decoration-2 underline-offset-8 hover:underline aria-[current]:font-medium aria-[current]:underline">{name}</Link>
        ))}
      </nav>
      {path !== "/fit" && <Link href="/fit" className={cn(buttonVariants(), "ml-auto h-11 px-4")}>新搭配</Link>}
    </>
  );
}
