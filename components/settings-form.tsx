"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { PersonFigures } from "@/components/person-figures";
import { Button } from "@/components/ui/button";
import { BUILDS, SEXES, type Config, type Place, type Preferences } from "@/lib/config-schema";
import { MAX_BIKE_PHOTOS } from "@/lib/photo-limits";
import type { FoundPlace } from "@/lib/places";
import type { FigureStatus } from "@/lib/schema";

const INPUT = "h-11 w-full min-w-0 rounded-md border bg-background px-3 text-base sm:text-sm";

/** 呼叫 API；失敗時回傳看得懂的原因。 */
async function call<T>(url: string, init?: RequestInit): Promise<{ data: T } | { error: string }> {
  try {
    const res = await fetch(url, init);
    const body = await res.json();
    return res.ok ? { data: body } : { error: body.error ?? "沒有成功，再試一次" };
  } catch {
    return { error: "連不上伺服器" };
  }
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="mt-12 border-t pt-8 first:mt-0 first:border-0 first:pt-0">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 mb-4 max-w-prose text-sm text-pretty text-muted-foreground">{hint}</p>
      {children}
    </section>
  );
}

function PlaceSearch({ onAdd }: { onAdd: (p: FoundPlace) => void }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ busy?: boolean; error?: string; places?: FoundPlace[] }>({});

  async function search(e: FormEvent) {
    e.preventDefault();
    setState({ busy: true });
    const r = await call<{ places: FoundPlace[] }>(`/api/places?q=${encodeURIComponent(q)}`);
    setState("error" in r ? { error: r.error } : { places: r.data.places });
  }

  return (
    <div className="mt-4">
      <form onSubmit={search} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} required aria-label="搜尋地點" placeholder="地名，或從地圖貼上座標" className={INPUT} />
        <Button type="submit" variant="outline" className="h-11 px-4" disabled={state.busy}>{state.busy ? "搜尋中…" : "搜尋"}</Button>
      </form>
      <div aria-live="polite">
        {state.error && <p className="mt-2 text-sm text-destructive">{state.error}</p>}
        {state.places?.length === 0 && <p className="mt-2 text-sm">找不到這個地名。在地圖 app 對地點按右鍵或長按，把座標複製過來貼上。</p>}
        {state.places && state.places.length > 0 && (
          <ul className="mt-2 divide-y rounded-md border">
            {state.places.map((p) => (
              <li key={`${p.lat},${p.lon}`}>
                <button className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => { onAdd(p); setState({}); setQ(""); }}>
                  <span>{p.name} <span className="text-muted-foreground">{p.detail}</span></span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">海拔 {p.elevation} 公尺</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Choice<K extends string>({ label, options, value, onChange }: { label: string; options: Record<K, string>; value: K; onChange: (v: K) => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-3">
      <span className="w-10 text-sm">{label}</span>
      <div className="flex rounded-full bg-muted p-1">
        {(Object.entries(options) as [K, string][]).map(([k, name]) => (
          <button key={k} aria-pressed={value === k} onClick={() => onChange(k)} className="rounded-full px-4 py-2 text-sm transition-colors aria-pressed:bg-background aria-pressed:font-medium aria-pressed:shadow-sm">{name}</button>
        ))}
      </div>
    </div>
  );
}

const WEAR_BELOW: [keyof Preferences["wearBelow"], string][] = [["longBottoms", "長車褲"], ["longSleeves", "長袖車衣"], ["jacket", "風衣"], ["gloves", "手套"]];

function PreferenceFields({ value, onChange }: { value: Preferences; onChange: (p: Preferences) => void }) {
  return (
    <>
      <ul className="grid gap-2 sm:grid-cols-2 sm:gap-x-8">
        {WEAR_BELOW.map(([key, name]) => (
          <li key={key}>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <span className="mr-auto font-medium">{name}</span>
              低於
              <input type="number" min={-20} max={45} placeholder="自動" value={value.wearBelow[key] ?? ""} className={cn(INPUT, "w-20 text-center tabular-nums")}
                onChange={(e) => onChange({ ...value, wearBelow: { ...value.wearBelow, [key]: Number.isNaN(e.target.valueAsNumber) ? null : e.target.valueAsNumber } })} />
              度才穿
            </label>
          </li>
        ))}
      </ul>
      <label className="mt-4 block text-sm">
        其他喜好（AI 配色時會照著挑）
        <textarea value={value.notes} maxLength={500} rows={3} onChange={(e) => onChange({ ...value, notes: e.target.value })}
          placeholder="例：喜歡低調的深色，襪子可以跳一點；不要全身同一個品牌" className="mt-1.5 block w-full rounded-md border bg-background p-3 text-base sm:text-sm" />
      </label>
    </>
  );
}

export function SettingsForm({ initial, initialPhotos, initialPersonPhotos, initialFigures, canGenerate }: {
  initial: Config; initialPhotos: string[]; initialPersonPhotos: string[]; initialFigures: FigureStatus[]; canGenerate: boolean;
}) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(initial);
  const [config, setConfig] = useState(initial);
  const [photos, setPhotos] = useState(initialPhotos);
  const [status, setStatus] = useState<{ busy?: boolean; error?: string; done?: boolean }>({});
  const [bike, setBike] = useState<{ busy?: boolean; error?: string }>({});

  const dirty = JSON.stringify(config) !== JSON.stringify(saved);
  const hasFigures = initialFigures.some((f) => f.ready);
  const remakes = hasFigures && (JSON.stringify(config.figure) !== JSON.stringify(saved.figure) || config.bike.paint !== saved.bike.paint);
  const edit = (patch: Partial<Config>) => { setConfig((c) => ({ ...c, ...patch })); setStatus({}); };
  const editPlace = (id: string, patch: Partial<Place>) => edit({ places: config.places.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

  function addPlace({ name, lat, lon, elevation, timezone }: FoundPlace) {
    edit({ places: [...config.places, { id: `p-${Date.now().toString(36)}`, name, lat, lon, elevation, timezone }] });
  }

  async function save() {
    setStatus({ busy: true });
    const r = await call<Config>("/api/config", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(config) });
    if ("error" in r) return setStatus({ error: r.error });
    setSaved(r.data);
    setConfig(r.data);
    setStatus({ done: true });
    router.refresh();
  }

  async function changePhotos(url: string, init: RequestInit) {
    setBike({ busy: true });
    const r = await call<{ photos: string[] }>(url, init);
    if ("data" in r) setPhotos(r.data.photos);
    setBike("error" in r ? { error: r.error } : {});
    router.refresh();
  }

  function upload(files: FileList) {
    const body = new FormData();
    for (const f of files) body.append("photos", f);
    changePhotos("/api/bike", { method: "POST", body });
    if (file.current) file.current.value = "";
  }

  return (
    <div>
      <Section title="常騎的地點" hint="「今天穿」依這些地點的天氣推薦，第一個是預設。山上的氣溫看海拔，搜尋結果不準時自己改。">
        <ul className="grid gap-2">
          {config.places.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <input aria-label="地點名稱" value={p.name} onChange={(e) => editPlace(p.id, { name: e.target.value })} className={INPUT} />
              <label className="flex shrink-0 items-center gap-1.5 text-sm whitespace-nowrap">
                海拔
                <input type="number" value={p.elevation} onChange={(e) => editPlace(p.id, { elevation: e.target.valueAsNumber || 0 })} className={cn(INPUT, "w-20 tabular-nums")} />
              </label>
              <Button variant="ghost" className="h-11 px-3" aria-label={`移除${p.name}`} onClick={() => edit({ places: config.places.filter((x) => x.id !== p.id) })}>移除</Button>
            </li>
          ))}
        </ul>
        <PlaceSearch onAdd={addPlace} />
      </Section>

      <Section title="穿著偏好" hint="體感溫度低於你填的度數，「今天穿」才會建議那一件。留空就照每件的適溫判斷。">
        <PreferenceFields value={config.preferences} onChange={(preferences) => edit({ preferences })} />
      </Section>

      <Section title="人物照片" hint="上傳自己的照片（最多 20 張，只放本人、18 歲以上），AI 會抓出你的樣子，組成三張底圖：站姿正面、站姿背面、騎乘側面（會用你的車照）。人物照和車照加起來最多 30 張；沒放人物照就用下面的無臉人台。">
        <PersonFigures initialPhotos={initialPersonPhotos} initialFigures={initialFigures} canGenerate={canGenerate} />
      </Section>

      <Section title="你的車" hint={`騎乘圖會照著照片畫你的車，最多 ${MAX_BIKE_PHOTOS} 張（和人物照加起來最多 30 張）。放一張正側面、一張車架近照最好；沒放就畫一台素黑公路車。`}>
        <div className="flex flex-wrap gap-3">
          {photos.map((name) => (
            <figure key={name} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media/bike/${name}`} alt="你的車" className="h-32 rounded-md bg-wall" />
              <Button variant="outline" className="absolute right-1.5 bottom-1.5 h-10 px-3" disabled={bike.busy} onClick={() => changePhotos(`/api/bike?name=${name}`, { method: "DELETE" })}>移除</Button>
            </figure>
          ))}
          <input ref={file} type="file" multiple accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} aria-label="選擇車的照片" onChange={(e) => e.target.files?.length && upload(e.target.files)} />
          <button onClick={() => file.current?.click()} disabled={bike.busy || photos.length >= MAX_BIKE_PHOTOS} className="h-32 rounded-md border-2 border-dashed px-6 text-sm hover:bg-muted disabled:opacity-50">{bike.busy ? "處理中…" : photos.length >= MAX_BIKE_PHOTOS ? `已達 ${MAX_BIKE_PHOTOS} 張` : `加車的照片（${photos.length}/${MAX_BIKE_PHOTOS}）`}</button>
        </div>
        {bike.error && <p role="alert" className="mt-2 text-sm text-destructive">{bike.error}</p>}

        <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
          <span>車架主色</span>
          {config.bike.colors.map((c, n) => (
            <span key={n} className="flex items-center">
              <input type="color" aria-label={`車架顏色 ${n + 1}`} value={c} className="size-11 cursor-pointer rounded-md border bg-background p-1"
                onChange={(e) => edit({ bike: { ...config.bike, colors: config.bike.colors.map((x, i) => (i === n ? e.target.value : x)) } })} />
              <Button variant="ghost" className="h-11 px-2" aria-label={`移除顏色 ${n + 1}`} onClick={() => edit({ bike: { ...config.bike, colors: config.bike.colors.filter((_, i) => i !== n) } })}>移除</Button>
            </span>
          ))}
          {config.bike.colors.length < 3 && <Button variant="outline" className="h-11 px-4" onClick={() => edit({ bike: { ...config.bike, colors: [...config.bike.colors, "#1b1b1d"] } })}>加顏色</Button>}
        </div>
        <label className="mt-4 block text-sm">
          車漆特徵（可省略，照片看不清楚的地方才寫）
          <textarea value={config.bike.paint} maxLength={500} rows={3} onChange={(e) => edit({ bike: { ...config.bike, paint: e.target.value } })}
            placeholder="例：消光黑，下管有白色小字" className="mt-1.5 block w-full rounded-md border bg-background p-3 text-base sm:text-sm" />
        </label>
      </Section>

      <Section title="人台體型" hint="沒放人物照片時用的無臉人台。選接近你的體型，版型看起來比較準；有放人物照片就改用人物照組裝底圖。">
        <div className="grid gap-3">
          <Choice label="性別" options={SEXES} value={config.figure.sex} onChange={(sex) => edit({ figure: { ...config.figure, sex } })} />
          <Choice label="體型" options={BUILDS} value={config.figure.build} onChange={(build) => edit({ figure: { ...config.figure, build } })} />
        </div>
      </Section>

      {(dirty || status.busy || status.error || status.done) && (
        <div className="fixed inset-x-0 bottom-0 z-20 animate-in border-t bg-background duration-200 slide-in-from-bottom-4">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-end gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
            <p aria-live="polite" className={`mr-auto text-sm ${status.error ? "text-destructive" : ""}`}>
              {status.error ?? (status.done && !dirty ? "已儲存" : remakes ? "底圖會用新設定重生。生過的搭配會留著，但同一套要再看就得重新付費生圖。" : "還沒儲存")}
            </p>
            {dirty && <Button variant="ghost" className="h-11 px-4" onClick={() => { setConfig(saved); setStatus({}); }}>還原</Button>}
            {dirty && <Button className="h-11 px-6" disabled={status.busy} onClick={save}>{status.busy ? "儲存中…" : "儲存"}</Button>}
          </div>
        </div>
      )}
    </div>
  );
}
