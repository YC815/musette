import { z } from "zod";
import { idSchema } from "@/lib/schema";
import { readItem, saveItem } from "@/lib/store";
import { guarded } from "@/lib/guard";

const input = z.object({ archiveOnly: z.boolean() });

/** 網站只能改「只存檔」；其他欄位走 pnpm closet set。 */
export const PATCH = guarded(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = idSchema.safeParse((await params).id);
  const body = input.safeParse(await request.json().catch(() => null));
  if (!id.success || !body.success) return Response.json({ error: "資料格式不對" }, { status: 400 });
  const item = await readItem(id.data);
  if (!item) return Response.json({ error: "找不到這件" }, { status: 404 });
  await saveItem({ ...item, archiveOnly: body.data.archiveOnly });
  return Response.json({ archiveOnly: body.data.archiveOnly });
});
