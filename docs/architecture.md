# 架構

```mermaid
flowchart LR
  P[網站：加照片] --> I[data/inbox]
  I --> A[Claude Code /ingest]
  A -->|分件、去背、查商品| D[data/items/ID]
  D --> L[衣櫃列表]
  D --> F[新搭配：平鋪預覽]
  F -->|按一次，補齊三個姿勢| C{快取有？}
  C -->|有| S[data/looks/KEY]
  C -->|沒有| O[OpenRouter] --> S
  S --> B[搭配集：一套一格]
```

## 使用者資料

產品是這個 repo，使用者是 `data/` 這個資料夾，兩者互不相干：更新程式不動資料，換資料夾就換一個人。位置可用 `.env.local` 的 `DATA_DIR` 改。空資料夾也要能正常開站。

```
data/
  inbox/                 還沒處理的原圖
  items/<id>/
    item.json            格式見 lib/schema.ts
    originals/           原始 HEIC，網站不對外提供
    front.jpg            轉正縮圖
    front.cut.webp       去背，列表與平鋪用
    front.ref.jpg        去背白底，送去生圖用
    official.jpg         官方商品圖
  figures/<pose>.img     底圖，每個姿勢一張（人台或人物照組裝）
    old/                 設定、照片換掉後搬來的舊底圖，不刪
  person/*.jpg           上傳的人物照，組裝底圖用（可省略）
  bike/*.jpg             自己的車，生騎乘底圖時當參考（可省略，最多 10 張）
  config.json            設定頁存的地點、穿著偏好、車色、人台體型（格式見 lib/config-schema.ts）
  suggestions/<key>.json AI 配過的搭配；可挑的單品、偏好、車或模型變了就換一份
  notes/                 自己的筆記（可省略）
  looks/<key>/           image.img ＋ look.json（組合、模型、實際花費）
```

## 快取鍵

姿勢、模型、提示詞、底圖內容、每件參考圖內容的雜湊。任何一個改變就是新圖，都沒變一定命中。`look.json` 最後寫入，有它才算完成。

## 同一套怎麼分組

脫掉風衣、背心後看得見的單品一樣，就是同一套；有穿和沒穿是它的不同版本。`look.json` 的 `outfits` 記下每張圖用在哪幾套（含被遮住的單品）。風衣整件遮住裡面，所以只差內搭的搭配會自動共用同一張風衣圖；背心看得到車衣，各自生。

## 進度

`POST /api/looks` 立刻回傳，圖在伺服器背景生；網頁每 1.5 秒用 `GET /api/looks` 問進度，離開再回來也接得上。進行中和失敗只記在記憶體，伺服器重開就回到「還沒生」，不自動重跑。

## 防止多花錢

同一套同時只跑一次；失敗不自動重試；只補還沒有的姿勢。
