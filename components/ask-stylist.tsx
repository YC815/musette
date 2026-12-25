"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { Plan } from "@/lib/plan";

/** 按了才呼叫 AI；配好存進資料夾，重新整理就會出現。 */
export function AskStylist({ plan, feels, again }: { plan: Plan; feels: number | null; again: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const busy = asking || refreshing;

  async function ask() {
    setAsking(true);
    setError(null);
    try {
      const res = await fetch("/api/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan, feels }) });
      if (res.ok) startRefresh(() => router.refresh());
      else setError((await res.json()).error);
    } catch {
      setError("連不上伺服器，再按一次");
    }
    setAsking(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <p aria-live="polite" className={error ? "text-sm text-destructive" : "sr-only"}>{error ?? (busy ? "AI 配色中" : "")}</p>
      <Button variant={again ? "outline" : "default"} className="h-11 px-5" disabled={busy} onClick={ask}>{busy ? "AI 配色中…" : again ? "再配 4 套" : "請 AI 配 4 套"}</Button>
    </div>
  );
}
