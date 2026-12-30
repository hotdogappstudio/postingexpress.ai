---
title: "各行業首頁 schema 準備程度"
description: "針對 138 個美容、時裝、電子產品、食品和 B2B 網站的試點，檢查 Organization、Product 和 FAQ schema。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "五個行業，138 個可讀取的網站。"
  - "沒有 schema 的比例因行業而異，詳見結果表。"
  - "在很多樣本中，首頁使用 FAQPage 仍然不常見。"
  - "請在線上 HTML 中核實 JSON-LD，而不只是看應用程式的畫面。"
faq:
  - q: "你們有爬取每一個產品網頁嗎？"
    a: "沒有。這次試點只檢查首頁層面的 schema。"
  - q: "首頁沒有 Product schema 算是失誤嗎？"
    a: "不一定。很多品牌會把 Product 標記放在產品網址上。首頁缺少 Organization 才是更明確的基本缺失。"
related: ["schema-markup-guide", "eeat-explained", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "為你的業務類型產生 JSON-LD。"
  button: "開啟免費的 schema 產生器"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "9835b1fe3f10c5bf"
translatedFromCard: "28374d7d680fcea6"
---

我們檢查了五個行業（**美容、時裝、電子產品、食品和 B2B**）的首頁結構化資料，看看有沒有任何 schema、Organization／LocalBusiness、Product 和 FAQPage。

::stat-row
---
items:
  - value: "138"
    label: "本次試點五個行業樣本的網站總數。"
    source: "SEOExpress.ai 各行業 schema 試點，2026 年 12 月"
  - value: "5"
    label: "用同一套首頁 schema 檢查來比較的行業數目。"
    source: "SEOExpress.ai 各行業 schema 試點，2026 年 12 月"
  - value: "13.6%"
    label: "第一個行業的無 schema 比例（見完整表格）。"
    source: "SEOExpress.ai 各行業 schema 試點，2026 年 12 月"
---
::

## 各行業結果

| 行業 | n | 無 schema | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
| 美容 | 22 | 13.6% | 77.3% | 9.1% | 0% |
| 時裝 | 17 | 11.8% | 64.7% | 5.9% | 0% |
| 電子產品 | 28 | 32.1% | 53.6% | 3.6% | 0% |
| 食品 | 21 | 42.9% | 38.1% | 9.5% | 4.8% |
| B2B | 50 | 22% | 66% | 6% | 18% |

\*Organization 一欄包括 LocalBusiness 類型的配對。

::bar-chart
---
title: "首頁沒有 schema 的比例"
unit: "%"
max: 100
items:
  - label: "美容"
    value: 13.6
  - label: "時裝"
    value: 11.8
  - label: "電子產品"
    value: 32.1
  - label: "食品"
    value: 42.9
  - label: "B2B"
    value: 22
source: "SEOExpress.ai 各行業 schema 試點，2026 年 12 月"
---
::

## 這代表甚麼

1. **行業網誌可以引用「無 schema」一欄**，例如寫「X% 的 Y 品牌首頁沒有 JSON-LD」。
2. **並非每門生意的首頁都需要 Product schema**，但 Organization 的清晰度通常是需要的。
3. **在很多樣本中，首頁使用 FAQPage 仍然不常見**；請把常見問題放在問題真正出現的網頁上。
4. **先產生標記，再在線上 HTML 中核實**。

## 工具

- [Schema 標記產生器](/tools/schema-generator)
- 教學：[schema 標記教學](/learn/schema-markup-guide)

## 研究方法說明

- 只檢查首頁的 JSON-LD 和 microdata（並非每個產品網址）。
- 行業標籤來自我們在爬取樣本池中整理的名單。
- 只計算可讀取的網站；回應的候選網站較少時，n 會有所不同。

## 如何解讀這份試點

請把每一個百分比視為我們**能夠完整讀取的網站**的快照，而不是整個互聯網的普查。對自動擷取設下速率限制、驗證挑戰或直接丟棄請求的主機，從來不會進入分母。這種偏差通常偏向本來就會回應守規矩爬蟲的網站：對想要公平技術基準的營運者來說很有用；但如果有人假裝這些數字描述了某個市場裏的每一間網店，那就不誠實了。

當兩個平台或市場並列比較時，請比較**同一個訊號**（例如 GPTBot 封鎖），而不是把爬蟲規則和內容品質的意見混為一談。本系列研究刻意只停留在我們免費工具已能顯示的 HTTP 層面：robots.txt 判定、`llms.txt` 是否存在及簡單的品質分類、首頁（有時包括網誌）的 schema 類型、sitemap 聲明，以及語言屬性。我們不會詢問付費模型某個品牌是否「值得」被引用。

如果某一欄的 **n** 很小，引用時請說明。一個方向性的 Wix 或出版商欄位，只要附上誠實的樣本數，仍然值得發表；但不值得把它變成關於整個平台的瘋傳說法。

## 為甚麼這些訊號對 GEO 仍然重要

生成式引擎優化不只是提示詞清單和品牌提及。會瀏覽或檢索的 AI 助理，仍然要**擷取**網頁、解析結構，並判斷這門生意是否清晰。一條 robots.txt 規則可能悄悄把你從搜尋導向的爬蟲中剔除，卻仍然開放給訓練爬蟲，或者剛好相反。缺少 Organization schema 不會阻擋爬取，但會令機器少了一個容易讀取、說明你是誰的標籤。空白或制式的 `llms.txt` 本身不會拖垮排名；它仍然是一個低成本的地方，讓你把 AI 代理指向你重視的網頁。

這些修正都不能取代經過量度的 AI 能見度（固定提示詞、競爭對手提及、引用追蹤）。它們只是避免自己犯錯。本系列研究的目的，是讓記者、代理商和營運者可以引用**第一手來源**，而不是反覆轉述坊間例子。

## 我們沒有量度甚麼

- 全站爬取、只靠 JavaScript 呈現的內容，或需要登入的網頁
- ChatGPT、Claude、Perplexity 或 Google AI Overviews 是否真的提及某個品牌
- 內容品質、E-E-A-T 敘述，或反向連結概況
- 付費廣告、應用程式商店上架情況，或網上市集刊登
- 確切的 CDN 或 WAF 供應商特徵（我們只描述 robots.txt 的分群）

如果你需要提及數據，請執行能見度掃描或固定提示詞組合。如果你需要網頁文案方面的協助，那是與這次 HTTP 試點不同的產品工作。

## 看完數字後的實用檢查清單

1. 打開你線上的 `/robots.txt`，確認 GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 和 Google-Extended 的設定符合你的意圖。
2. 親自擷取 `/llms.txt`。如果沒有，就產生一個。如果只是通用的代理範本，請加入你真實的摘要和重要網址。
3. 查看首頁原始碼中的 JSON-LD。最少要確認有 Organization（或 LocalBusiness）；只有在網頁內容支持時，才加入 Product／FAQ／HowTo。
4. 確認任何 `Sitemap:` 行在你聲明的確切主機上會回傳 HTTP 200。
5. 刻意設定 `html lang`。只有在你真的有不同地區語言版本時，才加入 hreflang。
6. 每次更換安全外掛程式、CDN「AI bot」預設或佈景主題後，都要重新檢查：範本式封鎖往往就在這些時候出現。

## 可重現性與引用

本研究的彙總指標凍結於產品儲存庫的 `research/benchmarks-2026/studies/schema-readiness-by-vertical/summary.json`。共用的爬取樣本池位於 `research/benchmarks-2026/pool/results.jsonl`。我們不會公開潛在客戶名單或電郵地址。引用任何數字時，請註明研究標題、月份（2026 年 12 月），以及該數字旁列出的 **n**。

SEOExpress.ai 上的相關免費工具：[AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)、[llms.txt 產生器](/tools/llms-txt-generator)，以及 [schema 標記產生器](/tools/schema-generator)。相關的 Learn 教學包括 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 解說](/learn/llms-txt-explained)，以及 [schema 標記](/learn/schema-markup-guide)。

## 總結

在 **138** 個網站中，首頁 schema 的採用率仍然因行業而異。請把上表當作可引用的試點數據，而不是對每個行業所有品牌的斷言。
