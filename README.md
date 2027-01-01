# 問 Gemini（Amazfit Active 2）

對手錶說話，問 Google Gemini，答案顯示在錶上。

手錶錄音 → 藍牙傳到手機的 Zepp App → 手機送給 Gemini → 答案回到手錶

- 一次一題，最長錄 30 秒。Gemini 不記得上一題，也不能上網查即時資料。
- 預設模型是 `gemini-3.5-flash-lite`，可以在手機的設定頁改。
- 金鑰只存在手機的 Zepp App。錄音問完就從手錶刪掉。
- 錄音會送到 Google。免費額度的內容可能被 Google 用來改進產品。

## 用手機直接安裝

1. 在手機 Zepp App 打開「我的 → 設定 → 關於」，連點 Zepp 圖示 7 次，開啟開發者模式。
2. 在開發者模式按右上角的 ＋ 掃描，掃你的錶型那一張：

| 圓錶 | 方錶 |
|---|---|
| <img src="install/qr-round-preview1.png" alt="圓錶安裝 QR code" width="260"> | <img src="install/qr-square-preview1.png" alt="方錶安裝 QR code" width="260"> |

App 會出現在開發者模式的「小程式」分頁。

`install/` 裡是預覽模式的安裝檔，因為 Zepp App 的開發者模式只收這種（`zeus build` 做的正式版會被拒絕）。檔案是在雲端編譯的，還沒有在真的手錶上跑過。安裝檔帶有 48 小時的期限欄位，過期後掃不了的話要重新編譯。

## 自己編譯再安裝（在 Mac 上做）

需要 Node.js 22 以上。

1. 安裝 Zepp 官方工具：

   ```
   npm install -g @zeppos/zeus-cli
   ```

2. 在這個資料夾裡安裝專案套件，登入 Zepp 帳號：

   ```
   npm install
   zeus login
   ```

3. 產生安裝用的 QR code。問你要選哪個裝置時，圓錶選 `active2-round`，方錶選 `active2-square`：

   ```
   zeus preview
   ```

4. 在手機 Zepp App 打開「我的 → 設定 → 關於」，連點 Zepp 圖示 7 次，開啟開發者模式。
5. 用 Zepp App 的掃描功能掃 QR code，App 就會裝到手錶上。

## 填 Gemini 金鑰（在手機上做）

1. 到 https://aistudio.google.com/api-keys 按 **Create API key**，複製金鑰。
2. 在 Zepp App 找到「問 Gemini」，打開它的設定，貼上金鑰。
3. 按 **測試金鑰**，看到「可以用」就完成了。沒反應的話，先在手錶上打開 App 再按一次。

金鑰不要貼到聊天、程式碼或 GitHub。

## 程式在哪裡

| 位置 | 做什麼 | 在哪裡執行 |
|---|---|---|
| `page/` | 錄音、等待、答案的畫面 | 手錶 |
| `utils/` | 麥克風和螢幕 | 手錶 |
| `app-side/` | 收錄音、呼叫 Gemini | 手機 |
| `setting/` | 金鑰和模型的設定頁 | 手機 |
| `shared/` | 手錶和手機共用的程式 | 兩邊 |

手錶錄出來的檔案是沒有外殼的 Opus 封包，Gemini 不收，所以 `shared/opus.js` 會在手機端把它包成標準的 Ogg 檔。

## 測試

```
npm test
```

`@zeppos/zml` 固定在 0.0.43：0.0.50 用了手錶編譯器看不懂的語法，預覽模式會編譯失敗。

測試用假的手錶、手機和 Google 跑完整流程，不需要安裝任何套件。模擬器不能錄音，所以錄音要在真的手錶上試。裝了 ffmpeg 的話，會順便檢查 Ogg 檔能不能解碼。
