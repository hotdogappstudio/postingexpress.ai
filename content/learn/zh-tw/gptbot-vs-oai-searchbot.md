---
title: "GPTBot 與 OAI-SearchBot：網站混淆訓練與搜尋用途的情況有多普遍？"
description: "試點（n=500）：3% 封鎖 GPTBot，同時仍允許 OAI-SearchBot。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "3% 封鎖 GPTBot，同時仍允許 OAI-SearchBot（n=500）。"
  - "1.8% 封鎖 OAI-SearchBot。"
  - "退出 GPTBot 與從 ChatGPT 搜尋中隱藏不是同一件事。"
  - "樣板式「封鎖 AI」清單經常忽略這個區分。"
faq:
  - q: "封鎖 GPTBot 會讓我從 ChatGPT 搜尋中消失嗎？"
    a: "單靠這一點不會。OpenAI 文件說明 OAI-SearchBot 用於 ChatGPT 搜尋，GPTBot 用於訓練。"
  - q: "ChatGPT-User 的用途是什麼？"
    a: "當有人請 ChatGPT 開啟某個網頁時，會使用這個代號。我們在表格中分開報告。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "查看您網域的 GPTBot 與 OAI-SearchBot 判定。"
  button: "開啟免費的 robots.txt 檢查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "d837fdb30de67550"
translatedFromCard: "33e31839d1716c7e"
---

OpenAI 文件將 **GPTBot** 用於訓練／模型資料收集，將 **OAI-SearchBot** 用於在 ChatGPT 搜尋中尋找可引用的頁面。網站營運者在設定 robots.txt 時仍常混淆兩者。我們分析了爬取的各類線上網站，統計區分這兩種爬蟲的網站比例。

::stat-row
---
items:
  - value: "3%"
    label: "封鎖 GPTBot、同時仍允許 OAI-SearchBot 的比例。"
    source: "SEOExpress.ai GPTBot 與 OAI-SearchBot 試點，2026 年 12 月（n=500）"
  - value: "1.8%"
    label: "封鎖 OAI-SearchBot（ChatGPT 搜尋爬蟲）的比例。"
    source: "SEOExpress.ai GPTBot 與 OAI-SearchBot 試點，2026 年 12 月（n=500）"
  - value: "4.8%"
    label: "封鎖 GPTBot（訓練爬蟲）的比例。"
    source: "SEOExpress.ai GPTBot 與 OAI-SearchBot 試點，2026 年 12 月（n=500）"
---
::

## 結果（n=500）

| 模式 | 比例 |
|---|---:|
| 兩者皆允許 | 95.2% |
| 封鎖 GPTBot、允許 OAI-SearchBot | 3% |
| 封鎖 OAI-SearchBot、允許 GPTBot | 0% |
| 兩者皆封鎖 | 1.8% |
| 封鎖 ChatGPT-User | 2.2% |

::bar-chart
---
title: "OpenAI 爬蟲模式"
unit: "%"
max: 100
items:
  - label: "兩者皆允許"
    value: 95.2
  - label: "只封鎖 GPTBot"
    value: 3
  - label: "只封鎖 OAI-SearchBot"
    value: 0
  - label: "兩者皆封鎖"
    value: 1.8
source: "SEOExpress.ai GPTBot 與 OAI-SearchBot 試點，2026 年 12 月（n=500）"
---
::

## 研究結果的意義

1. **只封鎖 GPTBot，不代表您已退出 ChatGPT 搜尋。**
2. **若您希望能在 ChatGPT 搜尋中被找到，請盯住 OAI-SearchBot**，而不只是 GPTBot。
3. **ChatGPT-User** 是第三個代號——當有人請 ChatGPT 開啟某個網頁時，用來擷取該頁。
4. **複製貼上的「封鎖所有 AI」清單**往往忽略這些差異。

## 如何檢查

- [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)——GPTBot、OAI-SearchBot、ChatGPT-User 等
- 教學：[該允許哪些 AI 爬蟲](/learn/ai-crawlers-robots-txt)

## 研究方法說明

- 來自電商、媒體與精選名單、最多 500 個上線網站的混合爬取池。
- 針對首頁路徑的 robots.txt 判定，邏輯與我們的免費檢查工具相同。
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

本研究的彙總指標已定稿，存放於產品儲存庫的 `research/benchmarks-2026/studies/gptbot-vs-oai-searchbot/summary.json`。共用的爬取資料集位於 `research/benchmarks-2026/pool/results.jsonl`。我們不公開潛在客戶名單或電子郵件。引用數據時，請註明研究標題、月份（2026 年 12 月）及該數據所對應的樣本數 **n**。

SEOExpress.ai 上相關的免費工具：[AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)、[llms.txt 產生器](/tools/llms-txt-generator)，以及[結構化資料標記產生器](/tools/schema-generator)。相關 Learn 教學包括 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 說明](/learn/llms-txt-explained)，以及[結構化資料標記](/learn/schema-markup-guide)。

## 結論摘要

在這次 **n=500** 的試點中，**3%** 封鎖了訓練（GPTBot），同時仍開放 ChatGPT 搜尋（OAI-SearchBot）——這正符合 OpenAI 文件中的區分。解釋差異時請引用這張表。
