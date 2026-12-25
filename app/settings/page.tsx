import { SettingsForm } from "@/components/settings-form";
import { readConfig } from "@/lib/config";
import { listBikePhotos, listPersonPhotos, readFigureStatus } from "@/lib/figures";
import { hasKey } from "@/lib/openrouter";
import { DATA_DIR } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "設定｜Musette" };

export default async function SettingsPage() {
  const [config, photos, personPhotos, figures] = await Promise.all([readConfig(), listBikePhotos(), listPersonPhotos(), readFigureStatus()]);
  return (
    <main className="mx-auto max-w-3xl px-4 pb-28 sm:px-6">
      <h1 className="pt-4 pb-8 text-3xl font-semibold">設定</h1>
      <SettingsForm initial={config} initialPhotos={photos} initialPersonPhotos={personPhotos} initialFigures={figures} canGenerate={hasKey()} />
      <section className="mt-12 border-t pt-8">
        <h2 className="text-xl font-semibold">生圖金鑰</h2>
        <p className="mt-2 max-w-prose text-sm">
          {hasKey() ? "已設定。" : <>還沒設定。在專案資料夾建 <code>.env.local</code>，寫入 <code>OPENROUTER_API_KEY=你的金鑰</code>，再重開網站。</>}
          花費上限請到 <a className="underline underline-offset-4" href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">OpenRouter</a> 設定。
        </p>
      </section>
      <section className="mt-12 border-t pt-8">
        <h2 className="text-xl font-semibold">你的資料在哪</h2>
        <p className="mt-2 max-w-prose text-sm">照片、單品、設定和生過的圖都在這個資料夾，不會上傳到 GitHub。備份或搬家時複製它就好。</p>
        <p className="mt-2 text-sm break-all"><code>{DATA_DIR}</code></p>
      </section>
    </main>
  );
}
