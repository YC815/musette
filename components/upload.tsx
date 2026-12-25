"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function Upload({ waiting }: { waiting: number }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  async function send(files: FileList) {
    setState({ busy: true });
    const body = new FormData();
    for (const f of files) body.append("photos", f);
    try {
      const res = await fetch("/api/inbox", { method: "POST", body });
      setState({ busy: false, error: res.ok ? undefined : (await res.json()).error });
      router.refresh();
    } catch {
      setState({ busy: false, error: "上傳中斷，再試一次" });
    }
    if (input.current) input.current.value = "";
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <p aria-live="polite" className={state.error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
        {state.error ?? (waiting > 0 ? `${waiting} 張照片等 AI 入庫` : "")}
      </p>
      <input ref={input} type="file" multiple accept="image/*,.heic,.heif" className="sr-only" aria-label="選擇照片" tabIndex={-1}
        onChange={(e) => e.target.files?.length && send(e.target.files)} />
      <Button className="h-11 px-5" disabled={state.busy} onClick={() => input.current?.click()}>{state.busy ? "上傳中…" : "加照片"}</Button>
    </div>
  );
}
