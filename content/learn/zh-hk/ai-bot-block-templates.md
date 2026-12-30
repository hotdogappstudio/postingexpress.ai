---
title: "封鎖 AI 機械人的設定，是否看似照抄的安全範本？"
description: "在 44 個封鎖 AI 的網站中，75% 符合範本式的 robots.txt 模式。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "75% 的 AI 封鎖者看似使用範本（n=44）。"
  - "27.3% 同時封鎖 GPTBot 和 Google-Extended。"
  - "20.5% 的封鎖者也封鎖了 OAI-SearchBot。"
  - "套用 CDN 或安全預設設定後，請重新審核 robots.txt。"
faq:
  - q: "你們是在指責 Cloudflare 或某個插件嗎？"
    a: "不是。我們只報告公開 robots.txt 檔案中的聚集模式。營運者應自行核實自己的預設設定。"
  - q: "怎樣才算「看似範本」？"
    a: "列出大量 AI user-agent、同時封鎖 GPTBot 和 Google-Extended，或把多個訓練機械人一併封鎖——這些啟發式規則都記錄在研究摘要中。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "看看範本是在封鎖 ChatGPT 搜尋，還是只封鎖訓練。"
  button: "打開免費的 robots.txt 檢查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "87c3bfb815f934e2"
translatedFromCard: "ed1cca40a597ea60"
---

當網站封鎖 AI 爬蟲時，這是經過深思熟慮的政策，還是**照抄的安全／CDN 範本**？在封鎖了至少一個我們追蹤的 AI 爬蟲的網站中，我們尋找範本式的模式：列出大量具名的 AI user-agent、GPTBot 與 Google-Extended 一併封鎖，以及多個訓練機械人的組合封鎖。

::stat-row
---
items:
  - value: "75%"
    label: "按我們的規則，robots.txt 看似範本的 AI 封鎖網站比例。"
    source: "SEOExpress.ai AI 機械人封鎖範本試點，2026 年 12 月（n=44）"
  - value: "27.3%"
    label: "同時封鎖 GPTBot 和 Google-Extended 的比例。"
    source: "SEOExpress.ai AI 機械人封鎖範本試點，2026 年 12 月（n=44）"
  - value: "20.5%"
    label: "這些封鎖者中，同時封鎖 OAI-SearchBot（ChatGPT 搜尋）的比例。"
    source: "SEOExpress.ai AI 機械人封鎖範本試點，2026 年 12 月（n=44）"
---
::

## 在封鎖 ≥1 個 AI 爬蟲的網站中（n=44）

| 模式 | 比例 |
|---|---:|
| 看似範本 | 75% |
| 同時封鎖 GPTBot + Google-Extended | 27.3% |
| 同時封鎖 ≥3 個以訓練為主的機械人 | 56.8% |
| 明確列出 4 個或以上的 AI user-agent | 75% |
| 也封鎖 OAI-SearchBot | 20.5% |
| 封鎖 GPTBot 但容許 OAI-SearchBot | 36.4% |

爬取池背景：在爬取的 **544** 個上線網站中，有 **44** 個封鎖者。

::bar-chart
---
title: "AI 封鎖者中的範本式模式"
unit: "%"
max: 100
items:
  - label: "看似範本"
    value: 75
  - label: "GPTBot + Google-Extended"
    value: 27.3
  - label: "也封鎖 OAI-SearchBot"
    value: 20.5
source: "SEOExpress.ai AI 機械人封鎖範本試點，2026 年 12 月（n=44）"
---
::

## 這代表甚麼

1. **如果你用過 WAF／「封鎖 AI 機械人」預設設定，請重新閱讀清單**——搜尋代號和訓練代號是不同的。
2. **同時封鎖 GPTBot 和 Google-Extended 是常見的組合**，並不證明你本來就打算封鎖兩者。
3. **封鎖訓練機械人，同時繼續容許 OAI-SearchBot**，對很多網店來說是一個合理一致的立場。
4. **用檢查工具核實**：每次更改 CDN 或安全插件後都要做。

## 檢查你的網站

- [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)
- 指南：[AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt)

## 研究方法說明

- 範本判斷是以規則為本的啟發式方法（具名 AI 代理、同時封鎖、多個訓練機械人組合），並非辨認供應商特徵。
- 我們不會聲稱某個 CDN 產生了某個檔案；我們只報告 robots.txt 中的聚集模式。
- 沒有使用 OpenRouter。

## 怎樣解讀這次試點

請把每個百分比視為**我們能夠完整讀取的網站**的快照，而不是整個互聯網的普查。對自動擷取設下速率限制、要求驗證或直接拒絕的主機，從來不會計入分母。這種偏差通常偏向本來就會回應有禮貌爬蟲的網站——對想取得公平技術基準的營運者來說很有用；但如果有人聲稱這些數字代表某個市場的每一間網店，就是不誠實。

當兩個平台或市場並列比較時，請比較**同一個訊號**（例如封鎖 GPTBot），不要把爬蟲規則和對內容質素的意見混為一談。本系列研究刻意只停留在我們免費工具已經顯示的 HTTP 層面：robots.txt 判定結果、`llms.txt` 是否存在及簡單的質素分類、首頁（有時包括網誌）的結構化標記類型、sitemap 宣告，以及語言屬性。我們不會問付費模型某個品牌是否「值得」被引用。

如果某一欄的 **n** 很小，引用時請說明。一個方向性的 Wix 或出版商欄位，只要附上坦白的樣本數，仍然值得發表；但不值得把它變成關於整個平台的爆紅說法。

## 為甚麼這些訊號對 GEO 仍然重要

生成式引擎優化不只是提示詞清單和品牌提及。會瀏覽或檢索資料的助手仍然要**擷取**網頁、解析結構，並判斷這門生意是否清晰。一條 robots.txt 規則可能在你不察覺的情況下，把你從搜尋導向的爬蟲中移除，同時讓訓練爬蟲繼續進入——或者剛好相反。缺少 Organization 結構化標記不會阻止爬取，但會令你失去一個讓機器輕易讀懂你是誰的標籤。空白或套用範本的 `llms.txt` 本身不會拖垮排名；它仍然是一個成本很低的地方，可以把代理引導到你重視的網頁。

這些修正都不能取代經過量度的 AI 能見度（固定提示詞、競爭對手提及、引用追蹤）。它們只是避免自己犯錯。本系列研究的目的，是讓記者、代理商和營運者可以引用**第一手來源**，而不是一再轉述坊間傳聞。

## 我們沒有量度甚麼

- 全站爬取、只靠 JavaScript 呈現的內容，或需要登入的網頁
- ChatGPT、Claude、Perplexity 或 Google AI Overviews 是否真的提到某個品牌
- 內容質素、E-E-A-T 敘述，或反向連結概況
- 付費廣告、應用程式商店上的曝光，或電商平台上的刊登
- 確切的 CDN 或 WAF 供應商特徵（我們只描述 robots.txt 的聚集模式）

如果你需要提及數據，請進行能見度掃描或使用一組固定的提示詞。如果你需要網頁文案方面的協助，那是另一項產品工作，與這次 HTTP 試點無關。

## 看完數字後的實用檢查清單

1. 打開你網站上線中的 `/robots.txt`，確認 GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 和 Google-Extended 的設定符合你的意圖。
2. 自己擷取 `/llms.txt`。如果沒有，就產生一個。如果只是通用的代理範本，請加上你真正的摘要和重要網址。
3. 查看首頁原始碼中的 JSON-LD。最少要確認有 Organization（或 LocalBusiness）；只有在網頁內容支持時，才加入 Product／FAQ／HowTo。
4. 確認任何 `Sitemap:` 行在你所宣告的確切主機上回傳 HTTP 200。
5. 刻意設定 `html lang`。只有在你真的有不同地區語言版本時，才加入 hreflang。
6. 每次更改安全插件、CDN 的「AI bot」預設設定或佈景主題後，都要重新檢查——範本式封鎖往往就在這些時候出現。

## 可重現性與引用

本研究的彙總指標已固定保存在產品程式庫的 `research/benchmarks-2026/studies/ai-bot-block-templates/summary.json` 中。共用的爬取池位於 `research/benchmarks-2026/pool/results.jsonl`。我們不會公開潛在客戶名單或電郵。引用某個數字時，請註明研究標題、月份（2026 年 12 月），以及該數字旁所列的 **n**。

SEOExpress.ai 上的相關免費工具：[AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)、[llms.txt 產生器](/tools/llms-txt-generator)和[結構化標記產生器](/tools/schema-generator)。相關的 Learn 指南包括 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 詳解](/learn/llms-txt-explained)和[結構化標記](/learn/schema-markup-guide)。

## 總結

在 **44** 個已經封鎖 AI 爬蟲的網站中，**75%** 符合我們的範本式規則。如果你的安全套件在你不知情下封鎖了 ChatGPT 搜尋，這次試點就是一個可供引用的理由，提醒你審核 robots.txt，而不是假設這是有意為之。
