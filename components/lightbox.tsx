"use client";

import { useRef, useState, type ReactNode } from "react";
import { lookSrc } from "@/components/shot-cell";
import { POSE_LABEL, type Look } from "@/lib/schema";

/** 回傳開圖的函式和要放進頁面的對話框。 */
export function useLightbox(): [(look: Look) => void, ReactNode] {
  const dialog = useRef<HTMLDialogElement>(null);
  const [look, setLook] = useState<Look | null>(null);
  const open = (next: Look) => { setLook(next); dialog.current?.showModal(); };
  return [open, (
    <dialog key="lightbox" ref={dialog} aria-label="放大圖" onClick={() => dialog.current?.close()} onClose={() => setLook(null)}
      className="m-auto max-h-none max-w-none bg-transparent backdrop:bg-foreground/80 open:animate-in open:duration-200 open:fade-in open:zoom-in-95">
      {look && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lookSrc(look)} alt={`${POSE_LABEL[look.pose]}上身圖`} className="max-h-[92dvh] max-w-[94vw] rounded-md" />
          <button autoFocus className="absolute top-3 right-3 h-11 rounded-full bg-background px-4 text-sm">關閉</button>
        </>
      )}
    </dialog>
  )];
}
