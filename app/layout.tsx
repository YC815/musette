import type { Metadata } from "next";
import { Barlow_Condensed } from "next/font/google";
import Link from "next/link";
import { Nav } from "@/components/nav";
import "./globals.css";

const display = Barlow_Condensed({ variable: "--font-display", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = { title: "Musette", description: "我的車衣與人身部品" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className={`${display.variable} antialiased`}>
      <body className="min-h-dvh">
        <header className="mx-auto flex min-h-19 max-w-7xl items-center gap-4 px-4 py-4 sm:gap-6 sm:px-6">
          <Link href="/" className="font-display text-2xl font-semibold max-sm:sr-only">Musette</Link>
          <Nav />
        </header>
        {children}
      </body>
    </html>
  );
}
