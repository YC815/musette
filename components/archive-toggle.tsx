"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveArchiveOnly } from "@/components/closet-grid";
import { Button } from "@/components/ui/button";

export function ArchiveToggle({ id, archiveOnly }: { id: string; archiveOnly: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button variant="outline" className="h-11 px-5" onClick={async () => { setError(await saveArchiveOnly(id, !archiveOnly)); router.refresh(); }}>
        {archiveOnly ? "恢復拿來搭配" : "標成只存檔"}
      </Button>
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </>
  );
}
