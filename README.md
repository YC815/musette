# Musette

自行車衣與人身部品的個人衣櫃：你只放照片，AI 分件、去背、查商品名，再把整套搭配穿到人台上給你看。

- **搭配集**：生過的每一套，一次三張（正面、背面、騎乘），可比較有穿和沒穿風衣
- **今天穿**：依指定地點與海拔的天氣，用配色規則推薦四套，不呼叫 AI
- **衣櫃**：全部單品，可標「只存檔」
- **新搭配**：點一件跳下一個部位，先免費平鋪預覽，喜歡再生圖

這個 repo 只有程式，不含任何照片或單品資料。

## 開始

需要 Node、pnpm。入庫另外需要 macOS、Xcode 命令列工具、ImageMagick 和 [Claude Code](https://claude.com/claude-code)。

```bash
pnpm install
pnpm dev --port 3417
```

1. 建 `.env.local`，寫入 `OPENROUTER_API_KEY=你的金鑰`。只有生圖需要，每張約 $0.06；沒有每日上限，要控制花費請在 OpenRouter 設額度。
2. 打開 http://localhost:3417 ，到「衣櫃」按「加照片」。
3. 在這個資料夾開 Claude Code，打 `/ingest` 入庫。
4. 按「新搭配」。

網站沒有登入功能，只適合在自己的電腦上跑。

## 個人設定（可省略）

`data/` 不進 git。車的照片放 `data/bike/*.jpg`，其他寫在 `data/config.json`：

```json
{
  "timezone": "Europe/Paris",
  "places": [{ "id": "alpe-d-huez", "name": "Alpe d'Huez", "lat": 45.0922, "lon": 6.0703, "elevation": 1850 }],
  "bike": { "colors": ["#1b1b1d"], "paint": "matte black with small white lettering" }
}
```

資料結構與快取方式見 [docs/architecture.md](docs/architecture.md)。天氣資料來自 [Open-Meteo](https://open-meteo.com/)。
