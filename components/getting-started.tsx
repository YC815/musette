import Link from "next/link";

/** 新安裝的人照順序做完就能用；做完的打勾，隨時可以離開再回來。 */
export function GettingStarted({ photos, items, places, keyReady }: { photos: number; items: number; places: number; keyReady: boolean }) {
  const steps = [
    { done: photos + items > 0, title: "放第一批照片", body: <>到<Link href="/closet">衣櫃</Link>按「加照片」。平放或掛起來拍，每件拍正面和背面。</> },
    { done: items > 0, title: "讓 AI 入庫", body: <>在專案資料夾開 Claude Code，打 <code>/ingest</code>。它會分件、去背、查商品名。</> },
    { done: places > 0, title: "填你的地點和車", body: <>到<Link href="/settings">設定</Link>加常騎的地點、車的照片和人台體型。</> },
    { done: keyReady, title: "設定生圖金鑰", body: <>步驟在<Link href="/settings">設定</Link>最下面。不生圖可以跳過，平鋪預覽免費。</> },
    { done: false, title: "搭第一套", body: <>按<Link href="/fit">新搭配</Link>，挑好按「生 3 張」，圖就會收進這一頁。</> },
  ];
  const current = steps.findIndex((s) => !s.done);
  return (
    <ol className="grid max-w-prose gap-6">
      {steps.map((s, n) => (
        <li key={s.title} aria-current={n === current ? "step" : undefined} className="group grid grid-cols-[2.5rem_1fr] gap-x-4">
          <span className="grid size-10 place-items-center rounded-full bg-muted font-display text-xl font-semibold tabular-nums group-aria-[current]:bg-signal group-aria-[current]:text-background">{s.done ? "✓" : n + 1}</span>
          <div className={s.done ? "text-muted-foreground" : ""}>
            <h2 className="font-medium">{s.title}{s.done && <span className="sr-only">（已完成）</span>}</h2>
            <p className="mt-0.5 text-sm [&_a]:underline [&_a]:underline-offset-4">{s.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
