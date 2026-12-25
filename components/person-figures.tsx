"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_PERSON_PHOTOS } from "@/lib/photo-limits";
import { POSE_LABEL, type FigureStatus } from "@/lib/schema";

const POLL_MS = 1500;

async function call<T>(url: string, init?: RequestInit): Promise<{ data: T } | { error: string }> {
  try {
    const res = await fetch(url, init);
    const body = await res.json();
    return res.ok ? { data: body } : { error: body.error ?? "沒有成功，再試一次" };
  } catch {
    return { error: "連不上伺服器" };
  }
}

const clearFigures = (figures: FigureStatus[]) => figures.map((f) => ({ ...f, ready: false, version: null, elapsedMs: null, error: null }));

export function PersonFigures({ initialPhotos, initialFigures, canGenerate }: { initialPhotos: string[]; initialFigures: FigureStatus[]; canGenerate: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState(initialPhotos);
  const [figures, setFigures] = useState(initialFigures);
  const [upload, setUpload] = useState<{ busy?: boolean; error?: string }>({});
  const [assemble, setAssemble] = useState<{ busy?: boolean; error?: string }>({});

  const running = figures.some((f) => f.elapsedMs !== null);
  const busy = running || Boolean(upload.busy) || Boolean(assemble.busy);
  const allReady = figures.every((f) => f.ready);
  const anyReady = figures.some((f) => f.ready);
  const showFigures = photos.length > 0 || figures.some((f) => f.version !== null || f.elapsedMs !== null);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/figures");
        if (!res.ok) return;
        const body = await res.json();
        const next: FigureStatus[] = body.figures;
        setFigures(next);
        if (!next.some((f) => f.elapsedMs !== null)) router.refresh();
      } catch {}
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [running, router]);

  async function changePhotos(url: string, init: RequestInit) {
    setUpload({ busy: true });
    const r = await call<{ photos: string[] }>(url, init);
    if ("data" in r) {
      setPhotos(r.data.photos);
      setFigures(clearFigures);
      setUpload({});
      router.refresh();
    } else setUpload({ error: r.error });
  }

  function uploadFiles(files: FileList) {
    const body = new FormData();
    for (const f of files) body.append("photos", f);
    changePhotos("/api/person", { method: "POST", body });
    if (input.current) input.current.value = "";
  }

  async function runAssemble(force: boolean) {
    setAssemble({ busy: true });
    const r = await call<{ figures: FigureStatus[] }>("/api/figures", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ force }),
    });
    if ("data" in r) {
      setFigures(r.data.figures);
      setAssemble({});
      router.refresh();
    } else setAssemble({ error: r.error });
  }

  function reassemble() {
    if (window.confirm("重新組裝會再呼叫 AI 生三張底圖並計費，確定？")) runAssemble(true);
  }

  const label = busy ? "組裝中…" : !photos.length ? "先加人物照片" : allReady ? "重新組裝" : anyReady ? "補齊底圖" : "組裝三張底圖";

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {photos.map((name) => (
          <figure key={name} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/media/person/${name}`} alt="人物照片" className="h-28 rounded-md bg-wall object-cover" />
            <Button variant="outline" className="absolute right-1 bottom-1 h-9 px-2.5" disabled={busy}
              onClick={() => changePhotos(`/api/person?name=${name}`, { method: "DELETE" })}>移除</Button>
          </figure>
        ))}
        <input ref={input} type="file" multiple accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} aria-label="選擇人物照片"
          onChange={(e) => e.target.files?.length && uploadFiles(e.target.files)} />
        <button onClick={() => input.current?.click()} disabled={busy || photos.length >= MAX_PERSON_PHOTOS}
          className="h-28 rounded-md border-2 border-dashed px-6 text-sm hover:bg-muted disabled:opacity-50">
          {upload.busy ? "上傳中…" : photos.length >= MAX_PERSON_PHOTOS ? `已達 ${MAX_PERSON_PHOTOS} 張` : `加人物照片（${photos.length}/${MAX_PERSON_PHOTOS}）`}
        </button>
      </div>
      {upload.error && <p role="alert" className="mt-2 text-sm text-destructive">{upload.error}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button className="h-11 px-5" disabled={busy || !photos.length || !canGenerate}
          onClick={allReady ? reassemble : () => runAssemble(false)}>{label}</Button>
        {running && (
          <p aria-live="polite" className="text-sm text-muted-foreground">
            AI 正在組裝三張底圖（正面先完成，再用正面生背面和騎乘），可以離開這頁，回來還會接著看。
          </p>
        )}
        {!running && assemble.error && <p role="alert" className="text-sm text-destructive">{assemble.error}</p>}
      </div>
      {!canGenerate && <p className="mt-2 text-sm text-muted-foreground">在 .env.local 填 OPENROUTER_API_KEY 才能組裝。</p>}
      {!photos.length && <p className="mt-2 text-sm text-muted-foreground">先加至少一張人物照片。沒放人物照片時，生圖會用下面的無臉人台。</p>}
      {photos.length > 0 && allReady && !running && (
        <p className="mt-2 text-sm text-muted-foreground">三張底圖已組裝，之後的搭配圖都會用這三張延伸；改人物照或車照後要重新組裝。</p>
      )}

      {showFigures && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {figures.map((f) => {
            const cellBusy = f.elapsedMs !== null;
            const hasImage = f.version !== null;
            return (
              <figure key={f.pose} className={cn("relative overflow-hidden rounded-md bg-wall", f.pose === "ride-side" ? "col-span-2 aspect-[3/2]" : "aspect-[2/3]")}>
                {hasImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={f.version} src={`/media/figures/${f.pose}.img?v=${f.version}`} alt={POSE_LABEL[f.pose]}
                    className={cn("size-full object-cover", cellBusy && "opacity-40")} />
                ) : (
                  <div className={cn("grid size-full place-items-center p-4 text-center text-sm", f.error && "text-destructive")}>
                    {cellBusy ? "AI 組裝中…" : f.error ?? (photos.length ? "按組裝產生" : "用人台時自動生")}
                  </div>
                )}
                {cellBusy && (
                  <div className="absolute inset-x-0 bottom-0 bg-background/85 px-3 py-2 text-xs tabular-nums">
                    {POSE_LABEL[f.pose]}：AI 組裝中… {Math.round((f.elapsedMs ?? 0) / 1000)} 秒
                  </div>
                )}
                {!cellBusy && hasImage && (
                  <figcaption className="absolute inset-x-0 bottom-0 bg-background/85 px-3 py-1.5 text-xs">{POSE_LABEL[f.pose]}</figcaption>
                )}
              </figure>
            );
          })}
        </div>
      )}
    </div>
  );
}
