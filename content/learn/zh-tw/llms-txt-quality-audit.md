---
title: "llms.txt 品質稽核：存在不等於有用"
description: "試點將 200 份線上 llms.txt 檔案分類：64.5% 為 Shopify agent 風格，32.5% 為品牌地圖。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "抽樣檔案中，64.5% 具有 Shopify agent 指示檔的特徵。"
  - "32.5% 具有品牌地圖的特徵。"
  - "更廣的上線池中，25% 缺少 llms.txt。"
  - "檔案存在，不代表供應商會使用它。"
faq:
  - q: "Shopify agent 風格的 llms.txt「不好」嗎？"
    a: "它仍是真正的檔案。對購物代理的幫助，可能比手寫品牌地圖更大。若您想掌握品牌說法，請改進摘要與連結。"
  - q: "所有 AI 系統都會讀 llms.txt 嗎？"
    a: "並非所有供應商都已確認會使用。請把它當成可選的清晰度，而不是排名保證。"
related: ["llms-txt-explained", "ai-crawlers-robots-txt", "schema-markup-guide"]
cta:
  text: "為重要頁面建立更清楚的 llms.txt。"
  button: "開啟免費的 llms.txt 產生器"
  to: "/tools/llms-txt-generator"
editor: true
translatedFrom: "5a0295610fc9a229"
translatedFromCard: "c81b1d9d12bf080c"
---

許多網站現在會在 `/llms.txt` 回傳某些內容。**存在不等於品質。** 我們把爬取中最多 200 份線上檔案，分為 Shopify 風格 agent 指示、品牌地圖、短制式文案，以及其他。

::stat-row
---
items:
  - value: "64.5%"
    label: "抽樣 llms.txt 檔案中，具有 Shopify／agent 預設指示特徵的比例。"
    source: "SEOExpress.ai llms.txt 品質稽核，2026 年 12 月（n=200）"
  - value: "32.5%"
    label: "具有品牌地圖的特徵（標題 + 連結／頁面清單）的比例。"
    source: "SEOExpress.ai llms.txt 品質稽核，2026 年 12 月（n=200）"
  - value: "0%"
    label: "屬於極短制式文案的比例。"
    source: "SEOExpress.ai llms.txt 品質稽核，2026 年 12 月（n=200）"
---
::

## 分類（n=200 份存在的檔案）

| 類別 | 比例 |
|---|---:|
| Shopify／agent 指示 | 64.5% |
| 品牌風格地圖 | 32.5% |
| 短制式文案 | 0% |
| 其他 | 3% |

在更廣的上線池（544 個網站）中，依我們的定義，**25%** 沒有合格的 `llms.txt`。

::callout{type="warning" title="llms.txt 無法證明什麼"}
主要 AI 供應商並未全部確認回答問題時會使用 llms.txt。一份紮實的檔案仍是成本很低的清晰度收穫；缺少檔案不代表您已經隱形。
::

## 研究結果的意義

1. **若您使用 Shopify，在慶祝「我們有 llms.txt」之前，先檢查檔案是否只是通用的 agent 草稿。**
2. **品牌地圖應列出您真正希望助理優先處理的頁面。**
3. **短制式文案幾乎幫不上忙**，頂多只是勾選一個核取方塊。
4. **先產生再編輯**——然後重新檢查線上網址。

## 如何改進您的檔案

- [llms.txt 產生器](/tools/llms-txt-generator)
- 教學：[llms.txt 說明](/learn/llms-txt-explained)

## 研究方法說明

- 存在 = `/llms.txt` 的非 HTML 內容超過 20 個字元。
- 類別是針對內文的啟發式關鍵字／結構規則（不是人工編輯評分）。
- 沒有使用 OpenRouter。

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

本研究的彙總指標已定稿，存放於產品儲存庫的 `research/benchmarks-2026/studies/llms-txt-quality-audit/summary.json`。共用的爬取資料集位於 `research/benchmarks-2026/pool/results.jsonl`。我們不公開潛在客戶名單或電子郵件。引用數據時，請註明研究標題、月份（2026 年 12 月）及該數據所對應的樣本數 **n**。

SEOExpress.ai 上相關的免費工具：[AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)、[llms.txt 產生器](/tools/llms-txt-generator)，以及[結構化資料標記產生器](/tools/schema-generator)。相關 Learn 教學包括 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 說明](/learn/llms-txt-explained)，以及[結構化資料標記](/learn/schema-markup-guide)。

## 結論摘要

在這次試點的 **200** 份線上 `llms.txt` 檔案中，**64.5%** 具有 Shopify agent 預設檔案的特徵，**32.5%** 具有品牌地圖的特徵。請引用類別組合，而不只是「有／沒有」。
