# crowdfunding-reward-planner — 群眾募資回饋方案試算

募資前先算清楚：逐檔設定回饋方案的售價、成本、運費，扣掉平台抽成、金流、營業稅與固定成本，算出每份實拿多少、要多少人贊助才不虧、達標 50%～300% 各賺多少（2026-12-02 由 tool-scaffold 建立骨架）

- 純靜態：`index.html`（CSS）＋`data.js`（計算引擎 `window.CRP`，node 可 require）＋`app.js`（畫面）＋`watermark.js`（`TOOL_WATERMARK` 馬克老師浮水印，列印用）＋`manual.html`＋PWA。
- 本機預覽 port **8929**（`.claude/launch.json` 的 `crowdfunding-reward-planner`）。visitor-badge `m255525.crowdfundingrewardplanner`（手冊 `.manual`）。
- **2026-12-02 已上線** <https://m255525.github.io/crowdfunding-reward-planner/>（`publish.mjs`：建 repo＋push → 開 Pages → 補 master 部署規則 → workflow_dispatch）。程式牆 `REPO_META`、github-dashboard、AI 工具導航已登記。改版後升 `service-worker.js` 的 `CACHE_NAME` 再 push。

## 規則（`data.js`，改了跑 `node tools/test_engine.mjs`）
- 每份實拿＝售價 − 售價×(平台%＋金流%) − 售價×稅率÷(100＋稅率)（內含）− 件數×單位成本×(1＋備品%) − 贈品 − 運費包材。
- 募到 R：贊助人數＝R÷平均客單價（占比加權，占比總和非 100 自動換算）；扣退款%後依占比分配。總件數 < MOQ → 多做件數×單位成本＝庫存成本。募資期間廣告＝收到金額×%。
- 全有全無（`allOrNothing`，預設 true）：R < 目標 → 不撥款，利潤＝−上架前固定成本（影片＋設計＋打樣＋固定廣告＋其他），開模不付。
- 不虧線 `breakEven`：關掉全有全無後二分法解利潤＝0；目標翻倍 40 次還是虧 → null（募再多都虧）。
- 提醒門檻（自訂經驗值）：每份虧、留下 < 20%、低於市售 6.5 折、占比非 100、超過 6 檔、沒有 ≤500 元入門方案、達標還虧、MOQ 庫存、限量不夠、全額退款損失。
- **不內建任何平台收費、不寫任何平台名稱**（各平台抽成不同且會調整）。回饋型募資營業稅：2026-12-02 查無財政部專屬函釋，只當使用者輸入的假設並請其問國稅局或會計師。範例 12 組虛構（2026-12-03 依台灣常見提案類型擴充；舊 id gadget/book/food 保留給 e2e）。

## 架構
- localStorage 前綴 `crp.`：`state`、`tab`、`fold`、`fsize`、`warnSeen`、`marquee`。
- 輸入只呼叫 `refresh()`，不重繪表單（焦點才不會跑掉）；欄位 change 時**只有數值真的被修正才重繪**，否則會吃掉使用者的下一次點擊。
- 備份 JSON `app:'crowdfunding-reward-planner'`。測試掛鉤 `window._tool`。
- state＝`{input, tiers, product, copy}`，`fix()` 正規化（備份還原也走它）。方案欄位 `data-t="i.key"`，新增／移動／刪除後 `redrawTiers()`；結果分頁 `#panel-result` 每次 refresh 重繪（沒有輸入框）；頂部 `#sumbar` 五格摘要。
- 分頁：🎁 方案與成本／📈 試算結果（**列印只印這頁**）／✍️ 募資頁文案／說明。
- 畫風：集資溫度計＋牛皮紙禮物吊牌（打洞＋紅繩）——深青綠 `--main`、珊瑚橘 `--accent`、薄荷方格紙底與彩紙碎點；手機 `.row` 兩欄。圖示 `tools/make_icons.py` 程式自繪（溫度計＋吊牌）。
- 「🔗 前後搭配的工具」卡片（2026-12-05）：`app.js` 的 `RELATED`（募資前／募資上線後兩組，連同作者 6 個線上工具），顯示在試算結果與說明分頁最下面，手冊有一節；連結用 `REL_BASE`，工具改名或下架要同步改這裡。
- 操作影片（2026-12-06）：`00_測試檔案/群眾募資回饋方案試算_操作影片.mp4`（7:58），專案 `00_測試檔案/crowdfunding-video/`。配音時「早鳥」的「鳥」會念錯，口白改說「超早優惠／早期優惠」；「回饋」「健診」用 `say` 只換配音念法。

## AI（BYOK）
- `ai.js`：7 家 `callLLM`＋`geminiModelFix` 複製自 `政府補助認證產生器/shop-opening-checklist/ai.js`（正本改了這裡也要改）。金鑰存 `crp.ai`，只在這台瀏覽器。⚙「🤖 AI 設定」。
- 原則：AI 只做解說與文字，數字與判斷一律由 `data.js` 規則決定；每個 AI 功能都要有「📋 複製提示詞」（沒金鑰也能用）。
- 募資頁文案：`copyPrompt` 要 JSON `{title,story,tiers:[{no,name,desc}],faq}`，`cleanAiCopy` 只收存在的方案編號、截字；「把方案名稱換成 AI 取的」只換 name。移動或刪除方案會清掉 AI 文案（編號會對不上）。

## 標準配備
跑馬燈（工作區公告 GAS，滑鼠移入暫停，不可關）、⚙ 常用設定（收合式：資料／顯示／關於本工具）、首訪警語＋頁面入口、`manual.html#creator` 完整版（改 `tools/manual_body.html` 後跑 `python tools/build_manual.py`，創作者區塊從賞鳥地圖範本複製）、PWA、訪客計數器、列印浮水印。

## 測試
- `node tools/test_engine.mjs`：每份拆解手算、占比換算、情境利潤、MOQ、退款、廣告與開模、全有全無、不虧線、預設情境、規則提醒、正規化、AI 清理、範例、2000 組亂數（共 6051 項）。
- `python tools/e2e_crp.py [截圖資料夾]`（Playwright，自己在 port 8939 起伺服器）：標準配備（警語、跑馬燈、收合設定、關於本工具、大字、備份還原、SW、manifest、手冊創作者、列印浮水印、390px）＋主功能。

## AI 備援
**AI 備援共用檔 `ai-backup.js`**（2026-12-30 加，正本在 `小工具/tool-scaffold/template/`，改正本後跑 `node ai-backup-sync.mjs --write`，不要直接改這份）：攔截送往 6 家 AI 官方網址的請求——停用的舊模型名稱自動換新、額度用完／忙碌／下架時換同一家其他模型（Gemini 都有免費額度的全試，其他家只往更便宜的換）、失敗時丟出中文原因與處理方法；要在其他程式之前載入。
