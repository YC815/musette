@AGENTS.md

# Musette

Next.js（App Router）＋ shadcn/ui ＋ Tailwind，pnpm。沒有資料庫。

## 產品和使用者資料分開

- 這個 repo 是公開產品，任何人都能裝。程式碼、測試、文件、commit 訊息都不寫特定使用者的單品、地點、車、照片或對話內容；例子用虛構的。
- 使用者資料全部在 `data/`（可用 `DATA_DIR` 換位置），不進 git。換掉資料夾就是換一個人，程式不能假設裡面有東西。
- 新的個人化需求：在 `lib/config-schema.ts` 加欄位、給空的預設值、在設定頁加入口，不寫死。
- 使用者自己的筆記與待辦在 `data/notes/`（有的話先看）。

## 檔案

- `lib/schema.ts`：部位、單品、搭配的格式，唯一來源
- `lib/store.ts`：所有讀寫檔案；寫入一律用 `writeAtomic`
- 頁面：`/` 搭配集（主軸，生過的搭配）、`/fit` 新搭配、`/today` 依天氣建議類型再配色、`/closet` 衣櫃、`/settings` 設定
- `lib/outfit.ts`：遮擋規則、同一套的分組（`groupLooks`）；`lib/look-key.ts`：快取鍵
- `lib/figures.ts`：底圖（無臉人台或人物照片組裝）；`lib/looks.ts`：生圖流程；`lib/openrouter.ts`：API；`lib/prompts.ts`：提示詞
- `lib/config-schema.ts`、`lib/config.ts`：使用者設定（地點、穿著偏好、車、人台體型），存 `data/config.json`；`lib/places.ts`：地點搜尋
- `lib/plan.ts`：長短袖、外層等類型的建議與篩選；`lib/stylist.ts`：AI 配色（OpenRouter 文字模型）與存檔
- `lib/weather.ts`：Open-Meteo 逐時預報收成八個時段；`lib/recommend.ts`、`lib/color.ts`：規則配色，不呼叫 AI
- `scripts/closet.ts`：AI 入口（`pnpm closet`）；`scripts/bench.ts`：比較模型（會花錢）
- `.claude/skills/ingest`：入庫流程

## 驗證

`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm build`、`pnpm closet check`

## 規矩

- 入庫照 `/ingest`；不手改 `item.json`，用 `pnpm closet set`。
- `archiveOnly`（只存檔）由使用者自己標，AI 不主動改。
- 商品名查不到就留 `null`，不准猜。
- 只有使用者按下按鈕或明講要生圖時才呼叫生圖或 AI 配色 API；失敗不自動重試。
- `data/`、`.env.local` 不進 git；不讀出 `.env.local` 的內容。
- 底圖：有放人物照片（最多 20 張，使用者在設定自願上傳）時，按「組裝」用照片生站姿正面、背面、騎乘側面三張底圖；沒放人物照時用無臉人台。車照最多 10 張，和人物照合計最多 30 張。搭配生圖一律拿這三張底圖延伸。
- 改人物照、車照或體型會把舊底圖搬到 `data/figures/old/`，下次組裝或生圖才重生；不要手動改底圖檔。
- 改 `lib/prompts.ts` 或單品的 `label` 會讓相關舊快取失效，改之前先告訴使用者；人台提示詞不要動，否則舊人台圖全部要重付費。
- 會寫入的 API 一律包 `guarded`（`lib/guard.ts`）：網站沒有登入，要擋跨站請求。
