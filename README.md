# Musette

自行車衣與人身部品的個人衣櫃：你只放照片，AI 分件、去背、查商品名，再把整套搭配穿到底圖上給你看（預設是無臉人台，也可以上傳自己的照片組裝成三張底圖）。

- **搭配集**：生過的每一套，一次三張（正面、背面、騎乘），可比較有穿和沒穿風衣
- **今天穿**：依你常騎地點的天氣與海拔，先建議穿哪種（長短袖、長短褲、風衣、手套），你調整後再挑配色；可以請 AI 配，也有免費的規則配法
- **衣櫃**：全部單品，可標「只存檔」
- **新搭配**：點一件跳下一個部位，先免費平鋪預覽，喜歡再生圖
- **設定**：你的地點、穿著偏好、車、人物照片（可選，最多 20 張，按組裝變成三張底圖）、人台體型

程式和你的資料完全分開：照片、單品、地點、車、生過的圖都在 `data/` 資料夾，不進 git。剛裝好是空的，照首頁的步驟填自己的。

## 安裝

需要 Node 22 以上、pnpm。入庫另外需要 macOS、Xcode 命令列工具、ImageMagick 和 [Claude Code](https://claude.com/claude-code)。

```bash
git clone https://github.com/YC815/musette.git
cd musette
pnpm install
pnpm dev --port 3417
```

打開 http://localhost:3417 ，首頁會一步步帶你：

1. 到「衣櫃」加照片。
2. 在專案資料夾開 Claude Code，打 `/ingest`，AI 幫你入庫。
3. 到「設定」填常騎的地點、車的照片和人台體型；想用自己當底圖的話上傳人物照片（最多 20 張）再按「組裝三張底圖」。
4. 要生圖的話，建 `.env.local` 寫入 `OPENROUTER_API_KEY=你的金鑰`，再重開網站。每張約 $0.06；AI 配色用同一把金鑰，一批 4 套不到 $0.001，要換模型就設 `TEXT_MODEL`（要能關閉推理）。花費上限在 OpenRouter 設。
5. 按「新搭配」。

網站沒有登入功能，只適合在自己的電腦上跑。

## 你的資料

- **備份、搬家**：複製 `data/`。
- **換位置或多人共用一份程式**：在 `.env.local` 設 `DATA_DIR=/你的/資料夾`。
- **更新程式**：`git pull` 不會動到資料。

資料結構見 [docs/architecture.md](docs/architecture.md)，設計理由見 [docs/decisions.md](docs/decisions.md)。天氣與地點資料來自 [Open-Meteo](https://open-meteo.com/)。
