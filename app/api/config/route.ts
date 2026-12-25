import { configSchema } from "@/lib/config-schema";
import { updateConfig } from "@/lib/figures";
import { guarded } from "@/lib/guard";

export const PUT = guarded(async (request) => {
  const parsed = configSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "設定格式不對" }, { status: 400 });
  await updateConfig(parsed.data);
  return Response.json(parsed.data);
});
