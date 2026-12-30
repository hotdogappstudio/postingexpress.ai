---
title: "GPTBot 與 OAI-SearchBot：網站有多常混淆訓練和搜尋"
description: "試點（n=500）：3% 封鎖了 GPTBot，同時容許 OAI-SearchBot。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "3% 封鎖了 GPTBot，同時容許 OAI-SearchBot（n=500）。"
  - "1.8% 封鎖了 OAI-SearchBot。"
  - "拒絕 GPTBot 用於訓練，並不等於在 ChatGPT 搜尋中隱藏自己。"
  - "範本式的「封鎖 AI」清單往往忽略了這個分別。"
faq:
  - q: "封鎖 GPTBot 會令我在 ChatGPT 搜尋中消失嗎？"
    a: "單靠這一點不會。OpenAI 的文件說明，OAI-SearchBot 用於 ChatGPT 搜尋，GPTBot 則用於訓練。"
  - q: "那 ChatGPT-User 呢？"
    a: "當有人要求 ChatGPT 打開某個網頁時，就會使用這個代號。我們在表格中另行列出。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "查看你網域的 GPTBot 和 OAI-SearchBot 判定結果。"
  button: "開啟免費的 robots.txt 檢查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "d837fdb30de67550"
translatedFromCard: "33e31839d1716c7e"
---

OpenAI 的文件說明，**GPTBot** 用於訓練／收集模型資料，**OAI-SearchBot** 則用於尋找可在 ChatGPT 搜尋中引用的網頁。但網站營運者仍然會在 robots.txt 中把兩者混淆。我們在一批混合的上線網站爬取結果中，量度了這種分開處理的情況有多常見。

::stat-row
---
items:
  - value: "3%"
    label: "封鎖 GPTBot 但仍然容許 OAI-SearchBot 的比例。"
    source: "SEOExpress.ai GPTBot 與 OAI-SearchBot 試點，2026 年 12 月（n=500）"
  - value: "1.8%"
    label: "封鎖 OAI-SearchBot（ChatGPT 搜尋爬蟲）的比例。"
    source: "SEOExpress.ai GPTBot 與 OAI-SearchBot 試點，2026 年 12 月（n=500）"
  - value: "4.8%"
    label: "封鎖 GPTBot（訓練用爬蟲）的比例。"
    source: "SEOExpress.ai GPTBot 與 OAI-SearchBot 試點，2026 年 12 月（n=500）"
---
::

## 結果（n=500）

| 模式 | 比例 |
|---|---:|
| 兩者都容許 | 95.2% |
| 封鎖 GPTBot，容許 OAI-SearchBot | 3% |
| 封鎖 OAI-SearchBot，容許 GPTBot | 0% |
| 兩者都封鎖 | 1.8% |
| 封鎖 ChatGPT-User | 2.2% |

::bar-chart
---
title: "OpenAI 爬蟲的模式"
unit: "%"
max: 100
items:
  - label: "兩者都容許"
    value: 95.2
  - label: "只封鎖 GPTBot"
    value: 3
  - label: "只封鎖 OAI-SearchBot"
    value: 0
  - label: "兩者都封鎖"
    value: 1.8
source: "SEOExpress.ai GPTBot 與 OAI-SearchBot 試點，2026 年 12 月（n=500）"
---
::

## 這代表甚麼

1. **只封鎖 GPTBot，並不代表你已退出 ChatGPT 搜尋**。
2. **如果你想在 ChatGPT 搜尋中被找到，就要留意 OAI-SearchBot**，而不只是 GPTBot。
3. **ChatGPT-User** 是第三個代號——當有人要求 ChatGPT 打開某個網頁時，用來擷取該網頁。
4. **照抄照貼的「封鎖所有 AI」清單**往往把這些分別混為一談。

## 怎樣檢查

- [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)——GPTBot、OAI-SearchBot、ChatGPT-User 等等
- 指南：[應該容許哪些 AI 爬蟲](/learn/ai-crawlers-robots-txt)

## 方法說明

- 混合資料池，最多 500 個來自電子商務、出版商和精選名單的上線網站。
- 以首頁路徑計算的 robots.txt 判定結果，採用與我們免費檢查工具相同的邏輯。
- 沒有使用 OpenRouter。

## 怎樣解讀這次試點

請把每個百分比看作**我們能完整讀取的網站**的快照，而不是整個互聯網的普查。限制請求頻率、要求驗證或丟棄自動擷取請求的主機，從來不會計入分母。這種偏差通常有利於本身已會回應守規矩爬蟲的網站——對想要公平技術基準的營運者來說，這很有用；但如果有人聲稱這些數字代表某個市場的每一間網店，那就是不誠實。

把兩個平台或市場並列比較時，請比較**同一個訊號**（例如封鎖 GPTBot 的比例），不要把爬蟲規則和對內容質素的看法混為一談。這個研究系列刻意只看我們免費工具已經顯示的 HTTP 層面：robots.txt 的判定結果、`llms.txt` 是否存在及簡單的質素分類、首頁（有時包括網誌）的結構化標記類型、Sitemap 聲明，以及語言屬性。我們不會問付費模型某個品牌是否「值得」被引用。

如果某一欄的 **n** 很小，引用時請說明。只具方向性的 Wix 或出版商數據，附上誠實的樣本數仍然值得發布；但不值得把它變成關於整個平台的瘋傳說法。

## 為甚麼這些訊號對 GEO 仍然重要

生成式引擎優化並不只是提示清單和品牌提及。會瀏覽或擷取資料的助手，仍然要先**擷取**網頁、解析結構，再判斷這門生意是否清楚明確。一條 robots.txt 規則可以在你不知情下，把你從搜尋用的爬蟲中移除，同時讓訓練用的爬蟲繼續讀取——或者剛好相反。缺少 Organization 結構化標記不會阻止爬取，但會令機器少了一個容易讀懂、說明你是誰的標籤。空白或套用範本的 `llms.txt` 本身不會令排名大跌；但它仍然是一個低成本的地方，可以把 AI 代理指向你重視的網頁。

這些修正都不能取代實際量度的 AI 能見度（固定提示、競爭對手提及、引用追蹤），它們只是幫你避免自擺烏龍。這個系列的研究，是為了讓記者、代理公司和營運者可以引用**第一手資料**，而不是重複轉述坊間傳聞。

## 我們沒有量度的項目

- 全站爬取、只靠 JavaScript 呈現的內容，或需要登入的網頁
- ChatGPT、Claude、Perplexity 或 Google AI Overviews 是否真的提到某個品牌
- 內容質素、E-E-A-T 論述或反向連結概況
- 付費廣告、應用程式商店的上架情況，或網上市集的產品刊登
- 確切的 CDN 或 WAF 供應商特徵（我們只描述 robots.txt 規則的聚集情況）

如果你需要提及數據，請進行能見度掃描或使用一組固定提示。如果你需要網頁文案方面的協助，那是另一項產品工作，與這次 HTTP 試點無關。

## 看完數字後的實用檢查清單

1. 打開你網站上線中的 `/robots.txt`，確認 GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 和 Google-Extended 的設定符合你的意圖。
2. 親自擷取 `/llms.txt`。如果檔案不存在，就產生一個；如果只是通用的代理範本，請加入你真正的簡介和重要網址。
3. 查看首頁原始碼中的 JSON-LD。最少要確認有 Organization（或 LocalBusiness）；只在網頁內容支持時，才加入 Product/FAQ/HowTo。
4. 確認每一行 `Sitemap:` 在你聲明的同一個主機上都傳回 HTTP 200。
5. 刻意設定 `html lang`。只有在你真的有不同地區版本時，才加入 hreflang。
6. 每次更改保安外掛程式、CDN 的「AI 爬蟲」預設設定或主題後，都要重新檢查——範本式的封鎖規則往往就在這些時候出現。

## 重現與引用

這項研究的匯總指標已固定保存在產品程式庫的 `research/benchmarks-2026/studies/gptbot-vs-oai-searchbot/summary.json` 中。共用的爬取資料池位於 `research/benchmarks-2026/pool/results.jsonl`。我們不會公開潛在客戶名單或電郵地址。引用任何數字時，請註明研究標題、月份（2026 年 12 月），以及該數字旁邊列出的 **n**。

SEOExpress.ai 的相關免費工具：[AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)、[llms.txt 產生器](/tools/llms-txt-generator)和 [schema 標記產生器](/tools/schema-generator)。相關的學習指南包括 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 解說](/learn/llms-txt-explained)和 [schema 標記教學](/learn/schema-markup-guide)。

## 總結

在這次 **n=500** 的試點中，**3%** 封鎖了訓練用爬蟲（GPTBot），同時讓 ChatGPT 搜尋（OAI-SearchBot）保持開放——這正符合 OpenAI 文件所說明的分工。解釋兩者分別時，請引用上表。
