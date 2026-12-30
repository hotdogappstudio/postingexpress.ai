---
title: "誰更常封鎖 AI 爬蟲：出版商還是中小企網店？"
description: "試點結果：62.9% 的出版商封鎖了至少一個我們追蹤的 AI 爬蟲，中小企網店則只有 13%。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "出版商封鎖任何 AI 爬蟲的比例：62.9%（n=35）。"
  - "中小企封鎖任何 AI 爬蟲的比例：13%（n=100）。"
  - "訓練爬蟲和搜尋爬蟲應該分開決定。"
  - "把出版商的 robots.txt 照搬到網店上，可能是錯誤的預設做法。"
faq:
  - q: "出版商的封鎖是「錯」的嗎？"
    a: "不一定。新聞機構往往有授權和模型訓練方面的顧慮，而中小企網店通常更重視被人發現。"
  - q: "你們有把 Googlebot 計算在內嗎？"
    a: "我們另外列出 Google-Extended。「任何 AI」的匯總統計集中在傳統 Googlebot／Bingbot 以外、以 AI 為主的爬蟲標識。"
related: ["ai-crawlers-robots-txt", "which-sources-ai-cites", "measure-ai-visibility"]
cta:
  text: "檢查你對 AI 爬蟲的容許和封鎖規則。"
  button: "開啟免費的 robots.txt 檢查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "fb9a4b659d8279ef"
translatedFromCard: "c18f1c97a4c6600e"
---

新聞機構和獨立出版商經常就 AI 爬取展開討論，而使用 Shopify、WordPress 和 Wix 的中小企網站通常都希望被人找到。我們比較了兩類網站封鎖主要 AI 爬蟲的比例。

::stat-row
---
items:
  - value: "62.9%"
    label: "封鎖了至少一個我們追蹤的非 Google／Bing AI 爬蟲的出版商比例。"
    source: "SEOExpress.ai 出版商對比中小企試點，2026 年 12 月（n=35 個出版商）"
  - value: "13%"
    label: "封鎖了至少一個我們追蹤的非 Google／Bing AI 爬蟲的中小企網店比例。"
    source: "SEOExpress.ai 出版商對比中小企試點，2026 年 12 月（n=100 個中小企）"
  - value: "42.9%"
    label: "出版商封鎖 GPTBot 的比例。"
    source: "SEOExpress.ai 出版商對比中小企試點，2026 年 12 月（n=35）"
---
::

## 封鎖比例

| 爬蟲 | 出版商（n=35） | 中小企網店（n=100） |
|---|---:|---:|
| GPTBot | 42.9% | 4% |
| OAI-SearchBot | 25.7% | 3% |
| ClaudeBot | 57.1% | 7% |
| PerplexityBot | 42.9% | 6% |
| Google-Extended | 28.6% | 5% |
| CCBot | 57.1% | 9% |
| 我們追蹤的任何 AI 爬蟲* | 62.9% | 13% |

\*在「任何 AI」的匯總統計中，單單封鎖 Googlebot／Bingbot 不會被視為「AI 封鎖」。

::bar-chart
---
title: "GPTBot 封鎖比例"
unit: "%"
max: 100
items:
  - label: "出版商"
    value: 42.9
  - label: "中小企網店"
    value: 4
source: "SEOExpress.ai 出版商對比中小企試點，2026 年 12 月"
---
::

## 這代表甚麼

1. **出版商和中小企的動機不同**：預計新聞網域封鎖訓練爬蟲的比例會較高。
2. **照搬出版商 robots.txt 的中小企網店**，可能會意外退出自己想出現的 AI 回答渠道。
3. **先比較 GPTBot 和 OAI-SearchBot**，然後才貼上一份「封鎖 AI」清單。
4. **這是存取權限，不是引用質素**。

## 檢查你的規則

- [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)

## 研究方法說明

- 出版商組別：爬取樣本池中經整理的新聞／媒體網域。
- 中小企組別：偵測到 Shopify／WordPress／Wix 的網站（以及已加標籤的組別）。
- 只計算可讀取的網站。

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

本研究的彙總指標凍結於產品儲存庫的 `research/benchmarks-2026/studies/publishers-vs-smb-ai-bots/summary.json`。共用的爬取樣本池位於 `research/benchmarks-2026/pool/results.jsonl`。我們不會公開潛在客戶名單或電郵地址。引用任何數字時，請註明研究標題、月份（2026 年 12 月），以及該數字旁列出的 **n**。

SEOExpress.ai 上的相關免費工具：[AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)、[llms.txt 產生器](/tools/llms-txt-generator)，以及 [schema 標記產生器](/tools/schema-generator)。相關的 Learn 教學包括 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 解說](/learn/llms-txt-explained)，以及 [schema 標記](/learn/schema-markup-guide)。

## 總結

出版商和中小企網店封鎖 AI 爬蟲的比例並不相同。在這次試點中（**35** 個出版商對比 **100** 個中小企），當你解釋為甚麼「媒體預設」的 robots.txt 不適合照搬到想獲得 AI 轉介流量的網店時，可以引用上表。
