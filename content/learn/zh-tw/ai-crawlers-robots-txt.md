---
title: "AI 爬蟲與 robots.txt：哪些爬蟲該允許，哪些該封鎖"
description: "一份 GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot、Google-Extended 等爬蟲的對照表，說明每一個的用途，並附上可直接複製的 robots.txt 規則。"
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "AI 公司會派出不同的爬蟲做不同的工作：尋找可在回答中引用的來源、應使用者要求擷取網頁，以及蒐集資料來訓練模型。每一種您都可以分別允許或封鎖。"
  - "如果您想被推薦，就不要封鎖負責回答與搜尋的爬蟲（例如 OAI-SearchBot、Claude-SearchBot、PerplexityBot），也不要封鎖一般的搜尋爬蟲（Googlebot、Bingbot）。"
  - "要不要封鎖 GPTBot、ClaudeBot 或 Google-Extended 這類訓練用爬蟲，是另一個獨立的決定；光是封鎖它們，並不會讓您從 AI 回答或 Google 搜尋中消失。"
  - "robots.txt 是一項請求，不是一道鎖。請用免費檢查工具確認結果，也別忘了檢查防火牆或 CDN。"
faq:
  - q: "如果我封鎖 GPTBot，ChatGPT 就不會再推薦我了嗎？"
    a: "OpenAI 表示，它的各項爬蟲設定彼此獨立。GPTBot 和訓練資料有關，OAI-SearchBot 則用來讓網站出現在 ChatGPT 搜尋中。只封鎖 GPTBot，應該不會讓您從搜尋型回答中消失，不過還是請以 OpenAI 目前的官方文件為準。"
  - q: "封鎖 Google-Extended 會傷害我的 Google 排名嗎？"
    a: "不會。依照 Google 的說明，Google-Extended 是用來控制內容是否用於 Gemini 和某些 AI 用途的設定。Google 搜尋和 AI Overviews 靠的是 Googlebot。"
  - q: "所有爬蟲都會遵守 robots.txt 嗎？"
    a: "信譽良好的爬蟲會遵守，但遵守與否全憑自願。至於由使用者觸發的擷取程式（也就是有人請 AI 助理開啟某個網頁時），有些營運者可能會用不同的方式處理。如果您需要強制執行，請使用防火牆或伺服器規則。"
  - q: "robots.txt 要放在哪裡？"
    a: "放在網域的根目錄，也就是 https://yourdomain.com/robots.txt 這個位置。每個子網域都需要自己的檔案。"
  - q: "如何測試？"
    a: "使用我們免費的 AI 爬蟲 robots.txt 檢查工具，它會依照標準的 robots.txt 規則讀取您的檔案，並顯示每個爬蟲的狀態。"
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "不確定您的 robots.txt 允許了什麼？用免費的 AI 爬蟲檢查工具，幾秒鐘就能查清楚。"
  button: "開啟免費檢查工具"
  to: "/tools/robots-checker"
translatedFrom: "5f1c354260ff169d"
---

**robots.txt** 是放在網站根目錄的純文字檔，用來告訴爬蟲可以擷取網站的哪些部分。對 AI 能見度來說，它多了一層新的重要性：有些 AI 爬蟲負責尋找可在回答中引用的來源，如果您封鎖它們，被點名的機會就會大幅降低。

::callout{type="tip" title="先檢查您自己的檔案"}
使用[免費的 AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)，確認下列哪些爬蟲目前能存取網站首頁。
::

## AI 爬蟲的三種工作

| 工作 | 實際發生的事 | 封鎖它代表 |
|---|---|---|
| **搜尋與回答** | 爬蟲為網頁建立索引，讓 AI 助理能找到並引用這些網頁 | 您被該 AI 助理的回答引用的機會大幅降低 |
| **應使用者要求擷取** | 有人請 AI 助理開啟某個網頁，擷取程式便前往造訪 | 有人提出要求時，AI 助理可能讀不到您的網頁 |
| **訓練** | 蒐集內容來建立或改良模型 | 您的內容不會被用於訓練（僅限會遵守規則的爬蟲） |

## AI 爬蟲與搜尋爬蟲對照表

名稱和行為是依照撰寫本文時各營運者的官方文件。這些內容會變動，所以在依賴它們之前，請先到營運者的網頁確認。

| User-agent 代號 | 營運者 | 工作 | 如果您的目標是被推薦 |
|---|---|---|---|
| `Googlebot` | Google | 搜尋爬取，也是 AI Overviews 的資料來源 | 允許 |
| `Bingbot` | Microsoft | Bing 搜尋，Copilot 的資料就來自這裡 | 允許 |
| `OAI-SearchBot` | OpenAI | 讓網站出現在 ChatGPT 搜尋中 | 允許 |
| `ChatGPT-User` | OpenAI | ChatGPT 使用者提出要求時擷取網頁 | 允許 |
| `GPTBot` | OpenAI | 蒐集訓練資料 | 由您決定 |
| `Claude-SearchBot` | Anthropic | 改善 Claude 的搜尋結果 | 允許 |
| `Claude-User` | Anthropic | Claude 使用者提出要求時擷取網頁 | 允許 |
| `ClaudeBot` | Anthropic | 蒐集訓練資料 | 由您決定 |
| `PerplexityBot` | Perplexity | 為 Perplexity 可引用的網頁建立索引 | 允許 |
| `Perplexity-User` | Perplexity | 使用者提出要求時擷取網頁 | 允許 |
| `Google-Extended` | Google | 控制用代號：決定內容是否用於 Gemini 和某些 AI 用途 | 由您決定（不影響搜尋） |
| `Applebot-Extended` | Apple | 控制用代號：決定內容是否用於 Apple 的 AI 模型 | 由您決定 |
| `CCBot` | Common Crawl | 公開的網頁資料集，廣泛用於模型訓練 | 由您決定 |
| `Meta-ExternalAgent` | Meta | 為 Meta 的 AI 模型蒐集內容 | 由您決定 |
| `Bytespider` | 字節跳動 | 為字節跳動的 AI 產品蒐集內容 | 由您決定 |
| `Amazonbot` | Amazon | Alexa 和 Amazon 的 AI 回答 | 與您相關就允許 |

## 三種常見目標的規則範本（可直接複製）

### 目標 1：到處都看得到您（並允許訓練）

完全沒有 robots.txt 時，效果也是這樣。不公開的區域請繼續封鎖。

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### 目標 2：在 AI 回答中被引用，但不讓內容用於模型訓練

```text
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

這裡沒有提到搜尋與回答用的爬蟲（OAI-SearchBot、ChatGPT-User、Claude-SearchBot、PerplexityBot 等），所以它們會遵循 `*` 的規則，可以讀取您的公開網頁。

### 目標 3：封鎖所有 AI 爬蟲

只有在您不希望任何 AI 產品使用或引用您的內容，而且能接受自己大概不會被推薦時，才選這一項。

```text
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: CCBot
Disallow: /
```

## 您的商家適合哪一種選擇？

| 商家類型 | 常見的選擇 | 原因 |
|---|---|---|
| 在地商家、商店、餐廳、診所 | 目標 1 或 2 | 您希望被找到、被推薦 |
| 網路商店 | 目標 1 或 2 | AI 回答裡有您的產品事實，就可能帶來買家 |
| 提供付費內容的媒體或出版者 | 目標 2 或 3 | 保護內容的價值；同時衡量少了能見度的代價 |
| 私人網站或會員專屬網站 | 目標 3 加上登入機制 | 讓內容不進入公開的索引 |

## robots.txt 背後的數字

Google 在文件中明確寫出它讀取這個檔案的限制。其他爬蟲可能不同，但這些數字是安全的基準。

::stat-row
---
items:
  - value: "500 KiB"
    label: "Google 會讀取的 robots.txt 大小上限。超過之後的規則會被忽略。"
    source: "Google Search Central，robots.txt 規格"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24 小時"
    label: "這是 Google 通常保留 robots.txt 快取的時間，因此最多可能需要一天才會偵測到變更。"
    source: "Google Search Central，robots.txt 規格"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50,000 個網址"
    label: "每個 Sitemap（網站地圖）檔案的上限（或未壓縮時 50 MB）。規模較大的網站會使用多個 Sitemap。"
    source: "Google Search Central，建立 Sitemap"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## robots.txt 不存在或無法讀取時的影響

伺服器傳送檔案的方式與檔案內容同樣重要。以下列出 Google 處理各種回應的方式。其他爬蟲的處理方式可能不同，請分別測試您關注的爬蟲。

| 您的伺服器對 /robots.txt 的回應 | Google 的做法 | 您的風險 |
|---|---|---|
| **200 且有規則** | 遵循規則 | 規則正確就沒有風險 |
| **404 或其他 4xx（429 除外）** | 視為沒有檔案：沒有任何限制 | 所有內容都可爬取，包括不公開的區域 |
| **重新導向**（最多五次） | 會跟著走；超過之後就視為 404 | 重新導向迴圈會讓您的規則無聲無息地失效 |
| **5xx 或 429** | 暫停爬取最多 12 小時，之後使用最後一份正常的版本，最多 30 天 | 伺服器故障可能讓整個網站的爬取停擺 |
| **逾時或 DNS 錯誤** | 通常會停止爬取，直到問題修正 | 爬取和 AI 引用都會停止 |

## 在常見平台上要去哪裡修改

選單會變動，所以請到您所用平台的說明頁面查詢目前的名稱。

| 平台 | robots.txt 通常在哪裡 | 常見陷阱 |
|---|---|---|
| **WordPress** | 透過 SEO 外掛編輯的虛擬檔案，或是網站根目錄中的實體檔案 | 開啟了某項安全或隱私設定，要求爬蟲不要爬取整個網站 |
| **Shopify** | 系統產生的檔案，可以用範本自訂 | 以為不能編輯，或是編輯時弄壞了預設規則 |
| **Wix** | 可以在主控台的 SEO 工具區編輯 | 忘了關掉測試階段的設定，或「hide from search」（對搜尋引擎隱藏）設定 |
| **Squarespace** | 自動產生，可編輯的範圍有限 | 誤用了全站的搜尋能見度開關 |
| **自架網站或主機代管** | 網站根目錄中的一個文字檔 | 上傳到子資料夾，而爬蟲不會去那裡找 |
| **Cloudflare 或其他 CDN** | 不在 robots.txt 裡，而是在爬蟲或 AI 爬蟲的設定中 | 一鍵封鎖 AI 爬蟲的功能，會蓋過 robots.txt 允許的內容 |

## 各種錯誤的損害排名

這是我們編輯團隊的排名：對一個希望被找到的商家來說，每種錯誤的代價有多高。

::ranking-table
---
title: "robots.txt 與爬蟲相關錯誤（編輯評估）"
scoreLabel: "損害程度"
headers: ["常見程度", "容不容易發現"]
rows:
  - name: "開發或測試階段留下的全站 Disallow: /"
    score: 98
    cells: ["常見", "用檢查工具很容易"]
  - name: "CDN 或防火牆封鎖 AI 爬蟲和不明爬蟲"
    score: 90
    cells: ["常見", "困難：在 robots.txt 裡看不出來"]
  - name: "本來只想封鎖訓練，卻封鎖了搜尋爬蟲（OAI-SearchBot、PerplexityBot）"
    score: 84
    cells: ["常見", "用檢查工具很容易"]
  - name: "/robots.txt 出現伺服器錯誤或重新導向迴圈"
    score: 78
    cells: ["偶爾", "中等"]
  - name: "規則寫在錯的子網域檔案裡"
    score: 62
    cells: ["偶爾", "中等"]
  - name: "檔案超過 500 KiB，後面的規則因此被忽略"
    score: 40
    cells: ["少見", "中等"]
---
::

## 常見的規則誤解

1. **每個 user-agent 一個群組**。爬蟲會遵循指名它的、最明確的那個群組。如果 `GPTBot` 有自己的群組，`*` 的規則就不再適用於它。
2. **規則的先後順序不是決定因素**。最長的相符規則優先；平手時，`Allow` 優先。
3. **空白的 `Disallow:` 代表全部允許**。`Disallow: /` 則是全部封鎖。
4. **每個子網域都需要自己的檔案**。`shop.yourdomain.com/robots.txt` 是另一個獨立的檔案。
5. **不要靠 robots.txt 來維護安全**。被 robots.txt 封鎖的網頁，仍可能被其他網站連結並由使用者查閱。
6. **robots.txt 擋的是爬取，不是建立索引**。想讓某個網頁不出現在搜尋結果中，要在爬蟲進得去的網頁上使用 `noindex` 規則。

## 爬蟲被擋下的另一個地方：您的防火牆或 CDN

許多網站並沒有寫 robots.txt 規則，卻還是封鎖了 AI 爬蟲。安全外掛、網頁應用程式防火牆和 CDN 可能會對不明爬蟲進行驗證或直接拒絕，有些 CDN 還提供一鍵封鎖 AI 爬蟲的功能，而且新網站可能預設就是開啟的。如果檢查工具顯示「已允許」，但 AI 助理還是讀不到您的網頁，請檢查：

- CDN 或防火牆的爬蟲或 AI 爬蟲設定。
- 有爬蟲防護功能的 WordPress 安全外掛。
- 主機層級的請求頻率限制或國家封鎖。

## 確認設定生效

::process-steps
---
title: "四步驟檢查"
items:
  - title: "開啟您的 robots.txt"
    body: "在瀏覽器中開啟 https://yourdomain.com/robots.txt 並讀一遍。如果看到的是 HTML 網頁，就表示這個檔案不存在。"
  - title: "執行檢查工具"
    body: "用免費的 AI 爬蟲檢查工具，查看每個爬蟲對您首頁的狀態。"
  - title: "檢查伺服器記錄"
    body: "在記錄中尋找這些爬蟲的名稱，確認它們有來造訪，而且得到正常的回應。"
  - title: "測試一個 AI 助理"
    body: "請一個有搜尋功能的 AI 助理摘要您的網站上的某個網頁，確認它能否讀取該頁。"
---
::

## 下一步

如需了解另一個常見的檔案，請讀 [llms.txt 說明](/learn/llms-txt-explained)；想看整體全貌，請讀 [AI 助理如何選擇推薦對象](/learn/how-ai-assistants-choose-who-to-recommend)。檢查工具只會讀取一個檔案。[免費網站檢查](/free-check)還會顯示哪些 AI 爬蟲能讀取您的網站，以及網站的其他技術問題。
