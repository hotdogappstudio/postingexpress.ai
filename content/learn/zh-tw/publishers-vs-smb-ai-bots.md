---
title: "媒體與小型商家：哪一類網站較常封鎖 AI 爬蟲？"
description: "試點：62.9% 的媒體 vs 13% 的小型商家，封鎖了至少一個我們追蹤的 AI 爬蟲。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "媒體的任一 AI 封鎖率：62.9%（n=35）。"
  - "小型商家的任一 AI 封鎖率：13%（n=100）。"
  - "訓練與搜尋爬蟲應分開決定。"
  - "把媒體的 robots.txt 複製到商店，可能是錯誤的預設。"
faq:
  - q: "媒體的封鎖「不對」嗎？"
    a: "不一定。新聞室常有授權與訓練方面的顧慮。小型商家通常優先考慮被找到。"
  - q: "統計是否包含 Googlebot？"
    a: "我們分開報告 Google-Extended。任一 AI 彙總聚焦在經典 Googlebot／Bingbot 之外的、偏 AI 導向的代號。"
related: ["ai-crawlers-robots-txt", "which-sources-ai-cites", "measure-ai-visibility"]
cta:
  text: "檢查您對 AI 爬蟲的允許與封鎖規則。"
  button: "開啟免費的 robots.txt 檢查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "fb9a4b659d8279ef"
translatedFromCard: "c18f1c97a4c6600e"
---

新聞室與獨立媒體常在辯論 AI 爬取。小型 Shopify、WordPress 與 Wix 網站通常希望被找到。我們比較了這兩種框架下，主要 AI 爬蟲的封鎖率。

::stat-row
---
items:
  - value: "62.9%"
    label: "封鎖至少一個我們追蹤、且非 Google／Bing 的 AI 爬蟲的媒體比例。"
    source: "SEOExpress.ai 媒體 vs 小型商家試點，2026 年 12 月（n=35 家媒體）"
  - value: "13%"
    label: "封鎖至少一個我們追蹤、且非 Google／Bing 的 AI 爬蟲的小型商家比例。"
    source: "SEOExpress.ai 媒體 vs 小型商家試點，2026 年 12 月（n=100 家小型商家）"
  - value: "42.9%"
    label: "媒體的 GPTBot 封鎖率。"
    source: "SEOExpress.ai 媒體 vs 小型商家試點，2026 年 12 月（n=35）"
---
::

## 封鎖率

| 機器人 | 媒體（n=35） | 小型商家（n=100） |
|---|---:|---:|
| GPTBot | 42.9% | 4% |
| OAI-SearchBot | 25.7% | 3% |
| ClaudeBot | 57.1% | 7% |
| PerplexityBot | 42.9% | 6% |
| Google-Extended | 28.6% | 5% |
| CCBot | 57.1% | 9% |
| 任一我們追蹤的 AI 機器人* | 62.9% | 13% |

\*在任一 AI 彙總中，不把單獨的 Googlebot／Bingbot 視為「AI 封鎖」。

::bar-chart
---
title: "GPTBot 封鎖率"
unit: "%"
max: 100
items:
  - label: "媒體"
    value: 42.9
  - label: "小型商家"
    value: 4
source: "SEOExpress.ai 媒體 vs 小型商家試點，2026 年 12 月"
---
::

## 研究結果的意義

1. **媒體與小型商家的誘因不同**——預期新聞網域會有較高的訓練機器人封鎖率。
2. **複製媒體 robots.txt 的小型商家**，可能無意間失去在目標 AI 回答中獲得推薦的機會。
3. **在貼上「封鎖 AI」清單之前，先比較 GPTBot 與 OAI-SearchBot。**
4. **這是存取，不是引用品質。**

## 檢查您的規則

- [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)

## 研究方法說明

- 媒體框架：爬取池中整理的新聞／媒體網域。
- 小型商家框架：Shopify／WordPress／Wix 偵測（以及標記框架）。
- 僅可讀取網站。

## 如何解讀本次試點研究

各項百分比僅反映調查當時我們**能夠完整讀取的網站**的情況，並非整個網路的普查結果。若主機限制自動擷取的頻率、要求額外驗證或直接捨棄請求，該網站便不計入分母。因此，樣本較多來自原本就會回應合規爬蟲的網站。這些數據可供網站營運者作為技術比較的基準，但不能代表某一市場的所有商店。

比較兩個平台或市場時，請以**同一項訊號**為準（例如是否封鎖 GPTBot），避免將爬蟲規則與內容品質的主觀評價混為一談。本系列研究僅分析免費工具可檢查的 HTTP 層資訊，包括 robots.txt 規則的判定結果、`llms.txt` 是否存在及其初步品質分級、首頁（部分研究亦涵蓋部落格）的結構化資料類型、sitemap 宣告及語言屬性。我們不會請付費模型評估某個品牌是否「值得」被引用。

若某欄的樣本數 **n** 偏小，請在引用時註明。以 Wix 或媒體網站為例，樣本數有限的結果仍可在註明樣本數後發表，供讀者了解初步趨勢，但不宜據此對整個平台作出概括性結論。

## 為什麼這些訊號對 GEO 仍然重要

生成式引擎最佳化不僅涉及提示詞清單和品牌提及。具備瀏覽或檢索功能的 AI 助理仍須**擷取**網頁、解析其結構，並判斷商家資訊是否清晰。一條 robots.txt 規則就可能在無意間封鎖搜尋爬蟲，卻允許訓練爬蟲存取網站，反之亦然。缺少 Organization 結構化資料不會妨礙爬取，但會減少一項有助於機器識別商家的標記。`llms.txt` 內容空白或僅採用制式範本，本身不會導致排名大幅下跌；完善這份檔案仍是引導 AI 代理程式前往重要網頁的低成本方法。

這些修正有助於排除網站設定造成的障礙，但無法取代 AI 能見度的實際衡量，例如使用固定提示詞、記錄競爭對手被提及的情況及追蹤引用來源。本系列研究旨在為記者、代理商和網站營運者提供可引用的**第一手資料**，避免反覆轉述個別案例。

## 本研究未涵蓋的項目

- 全站爬取、僅靠 JavaScript 渲染的內容，或需登入的頁面
- ChatGPT、Claude、Perplexity 或 Google AI Overviews 是否實際提及某個品牌
- 內容品質、E-E-A-T 敘事，或反向連結的分布
- 付費廣告、應用商店曝光，或市集刊登
- 精確的 CDN 或 WAF 廠商指紋（我們只描述 robots.txt 的群集）

如需了解品牌被提及的情況，請執行能見度掃描，或使用一組固定的提示詞進行測試。網頁文案的撰寫與修改則屬於另一項服務，不在本次 HTTP 試點研究的範圍內。

## 根據研究結果擬定的檢查清單

1. 開啟網站的 `/robots.txt`，確認 GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 與 Google-Extended 的規則符合預期。
2. 直接擷取 `/llms.txt`。若檔案不存在，請建立一份；若內容僅為通用的 agent 範本，請補充網站的實際簡介和重要網址。
3. 檢視首頁原始碼中的 JSON-LD。確認至少包含 Organization（或 LocalBusiness）標記；只有在頁面包含相應內容時，才加入 Product／FAQ／HowTo 標記。
4. 確認每一行 `Sitemap:` 所列的網址均能在指定主機上回傳 HTTP 200。
5. 根據頁面語言設定 `html lang`。只有在網站確實提供不同語言或地區版本時，才加入 hreflang。
6. 每次變更安全外掛、CDN「AI bot」預設值或佈景主題後，請重新檢查設定，因為這些變更可能引入範本中的封鎖規則。

## 可重現性與引用

本研究的彙總指標已定稿，存放於產品儲存庫的 `research/benchmarks-2026/studies/publishers-vs-smb-ai-bots/summary.json`。共用的爬取資料集位於 `research/benchmarks-2026/pool/results.jsonl`。我們不公開潛在客戶名單或電子郵件。引用數據時，請註明研究標題、月份（2026 年 12 月）及該數據所對應的樣本數 **n**。

SEOExpress.ai 上相關的免費工具：[AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)、[llms.txt 產生器](/tools/llms-txt-generator)，以及[結構化資料標記產生器](/tools/schema-generator)。相關 Learn 教學包括 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 說明](/learn/llms-txt-explained)，以及[結構化資料標記](/learn/schema-markup-guide)。

## 結論摘要

媒體與小型商家封鎖 AI 爬蟲的比例不同。在這次試點（**35** 家媒體 vs **100** 家小型商家）中，當您解釋為什麼「媒體預設」robots.txt 不適合想要 AI 推薦流量的商店時，請引用這張表。
