---
title: "AI 爬蟲與 robots.txt：哪些爬蟲該允許，哪些該封鎖"
description: "GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot、Google-Extended 等爬蟲的參考表：各自的用途，以及可直接複製的 robots.txt 規則。"
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "AI 公司會用不同的爬蟲做不同的工作：尋找可在答案中引用的來源、應用戶要求擷取某個網頁，以及收集資料來訓練模型。你可以逐一允許或封鎖每個爬蟲。"
  - "如果你想獲得推薦，就不要封鎖答案和搜尋用的爬蟲（例如 OAI-SearchBot、Claude-SearchBot、PerplexityBot），也不要封鎖一般的搜尋爬蟲（Googlebot、Bingbot）。"
  - "封鎖 GPTBot、ClaudeBot 或 Google-Extended 這類訓練用爬蟲是另一個獨立的決定，單是這樣做並不會令你從 AI 答案或 Google 搜尋中消失。"
  - "robots.txt 是一項請求，不是一把鎖。請用免費檢查工具查看結果，也要檢查你的防火牆或 CDN。"
faq:
  - q: "如果我封鎖 GPTBot，ChatGPT 會不再推薦我嗎？"
    a: "OpenAI 表示，旗下各個爬蟲的設定互相獨立。GPTBot 與訓練資料有關，而 OAI-SearchBot 則用來讓網站在 ChatGPT 搜尋中出現。只封鎖 GPTBot 應該不會令你從搜尋答案中消失，但請以 OpenAI 目前的說明文件為準。"
  - q: "封鎖 Google-Extended 會損害我的 Google 排名嗎？"
    a: "不會。按 Google 的說明，Google-Extended 是用來控制內容會否用於 Gemini 和某些 AI 用途的設定。Google 搜尋和 AI Overviews 依靠的是 Googlebot。"
  - q: "所有爬蟲都會遵守 robots.txt 嗎？"
    a: "信譽良好的爬蟲會遵守，但遵守與否屬自願性質。由用戶發起的擷取程式（即有人要求助手打開某個網頁），部分營運者可能會另作處理。如果你需要強制執行，請使用防火牆或伺服器規則。"
  - q: "robots.txt 應該放在哪裡？"
    a: "放在網域的根目錄，即 https://yourdomain.com/robots.txt 這個位置。每個子網域都需要自己的檔案。"
  - q: "怎樣測試？"
    a: "使用我們免費的 AI 爬蟲 robots.txt 檢查工具，它會按標準的 robots.txt 規則讀取你的檔案，並顯示每個爬蟲的狀態。"
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "不確定你的 robots.txt 允許了甚麼？用免費的 AI 爬蟲檢查工具，幾秒鐘就能查清楚。"
  button: "開啟免費檢查工具"
  to: "/tools/robots-checker"
translatedFrom: "c137520d2bbd0681"
---

**robots.txt** 是放在網站根目錄的純文字檔案，用來告訴爬蟲可以擷取網站的哪些部分。對 AI 能見度來說，它多了一層新的意義：有些 AI 爬蟲會尋找可在答案中引用的來源，如果你封鎖它們，你被提到的機會就會大減。

::callout{type="tip" title="先檢查你自己的檔案"}
使用[免費的 AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)，看看下列哪些爬蟲現在可以到達你的首頁。
::

## AI 爬蟲的三種工作

| 工作 | 實際情況 | 封鎖它的後果 |
|---|---|---|
| **搜尋和答案** | 爬蟲為網頁建立索引，讓助手可以找到並引用 | 你在該助手的答案中被引用的機會大減 |
| **應用戶要求擷取** | 有人要求助手打開某個網頁，擷取程式便會到訪該頁 | 用戶提出要求時，助手可能無法讀取你的網頁 |
| **訓練** | 收集內容來建立或改進模型 | 你的內容不會被用於訓練（只限遵守規則的爬蟲） |

## AI 爬蟲和搜尋爬蟲參考表

名稱和行為均以撰寫本文時各營運者的說明文件為準。這些資料會改變，所以在依賴之前，請先到營運者的頁面確認。

| User-agent 代號 | 營運者 | 工作 | 如果你的目標是獲得推薦 |
|---|---|---|---|
| `Googlebot` | Google | 搜尋爬取，也是 AI Overviews 的來源 | 允許 |
| `Bingbot` | Microsoft | Bing 搜尋，Copilot 的資料來自這裡 | 允許 |
| `OAI-SearchBot` | OpenAI | 讓網站在 ChatGPT 搜尋中出現 | 允許 |
| `ChatGPT-User` | OpenAI | 在 ChatGPT 用戶要求時擷取網頁 | 允許 |
| `GPTBot` | OpenAI | 收集訓練資料 | 由你決定 |
| `Claude-SearchBot` | Anthropic | 改善 Claude 的搜尋結果 | 允許 |
| `Claude-User` | Anthropic | 在 Claude 用戶要求時擷取網頁 | 允許 |
| `ClaudeBot` | Anthropic | 收集訓練資料 | 由你決定 |
| `PerplexityBot` | Perplexity | 為 Perplexity 可引用的網頁建立索引 | 允許 |
| `Perplexity-User` | Perplexity | 在用戶要求時擷取網頁 | 允許 |
| `Google-Extended` | Google | 控制代號：內容會否用於 Gemini 和某些 AI 用途 | 由你決定（不影響 Google 搜尋） |
| `Applebot-Extended` | Apple | 控制代號：內容會否用於 Apple 的 AI 模型 | 由你決定 |
| `CCBot` | Common Crawl | 公開的網絡資料集，廣泛用於模型訓練 | 由你決定 |
| `Meta-ExternalAgent` | Meta | 為 Meta 的 AI 模型收集內容 | 由你決定 |
| `Bytespider` | 字節跳動 | 為字節跳動的 AI 產品收集內容 | 由你決定 |
| `Amazonbot` | Amazon | Alexa 和 Amazon 的 AI 答案 | 如與你有關便允許 |

## 三個常見目標的規則，可直接複製貼上

### 目標 1：到處都能被看見（並允許訓練）

完全沒有 robots.txt 時，效果也是這樣。私人區域請繼續封鎖。

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### 目標 2：在 AI 答案中被引用，但不讓內容用於模型訓練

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

規則沒有提到搜尋和答案用的爬蟲（OAI-SearchBot、ChatGPT-User、Claude-SearchBot、PerplexityBot 等），所以它們會跟從 `*` 的規則，可以讀取你的公開網頁。

### 目標 3：封鎖所有 AI 爬蟲

只有在你不想任何 AI 產品使用或引用你的內容，並且接受自己很可能不會獲得推薦時，才選這一項。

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

## 哪個選擇適合你的生意？

| 業務類型 | 一般選擇 | 原因 |
|---|---|---|
| 本地商戶、商店、餐廳、診所 | 目標 1 或 2 | 你希望被找到和獲得推薦 |
| 網上商店 | 目標 1 或 2 | AI 答案中的產品資料可以帶來買家 |
| 有付費內容的出版商 | 目標 2 或 3 | 保護內容的價值；衡量失去能見度的代價 |
| 私人或只限會員的網站 | 目標 3 加登入 | 不讓內容進入公開索引 |

## robots.txt 背後的數字

Google 在說明文件中列明了它讀取這個檔案的確切限制。其他爬蟲或有不同，但以這些數字為基準就很穩妥。

::stat-row
---
items:
  - value: "500 KiB"
    label: "Google 讀取 robots.txt 的大小上限。超出這個上限之後的規則會被忽略。"
    source: "Google Search Central，robots.txt 規格"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24 小時"
    label: "Google 一般快取你的 robots.txt 的時間，所以改動最多可能要一天才會被發現。"
    source: "Google Search Central，robots.txt 規格"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50,000 個網址"
    label: "每個 Sitemap（網站地圖）檔案的上限（或未壓縮時 50 MB）。較大的網站會使用多個 Sitemap。"
    source: "Google Search Central，建立 Sitemap"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## robots.txt 不存在或出錯時會怎樣

檔案如何傳回，與檔案的內容同樣重要。以下是 Google 對每種回應的處理方式；其他爬蟲各有不同，所以請測試你在意的那些。

| 你的伺服器對 /robots.txt 的回應 | Google 的做法 | 對你的風險 |
|---|---|---|
| **200 並附有規則** | 遵從規則 | 規則正確的話就沒有風險 |
| **404 或其他 4xx（429 除外）** | 當作沒有檔案：沒有任何限制 | 所有內容都可被爬取，包括私人區域 |
| **重新導向**（最多五次） | 跟隨重新導向；超過之後當作 404 處理 | 重新導向循環會令你的規則無聲無息地失效 |
| **5xx 或 429** | 暫停爬取最多 12 小時，然後使用最後一份正常的版本，最多 30 天 | 伺服器故障可能令整個網站的爬取停頓 |
| **逾時或 DNS 錯誤** | 一般會停止爬取，直至問題修正 | 爬取和 AI 引用都會停止 |

## 在常見平台上到哪裡修改

選單會改變，所以請在你所用平台的說明頁面查找目前的名稱。

| 平台 | robots.txt 通常在哪裡 | 常見陷阱 |
|---|---|---|
| **WordPress** | 透過 SEO 外掛程式編輯的虛擬檔案，或網站根目錄中的實體檔案 | 某項保安或私隱設定，叫爬蟲不要爬取整個網站 |
| **Shopify** | 自動產生的檔案，可以用範本自訂 | 以為無法編輯，或者編輯時弄壞了預設規則 |
| **Wix** | 可在控制台的 SEO 工具區域編輯 | 忘了關掉測試環境或「hide from search」（不在搜尋中顯示）設定 |
| **Squarespace** | 自動產生，只能作有限度的編輯 | 誤用了控制整個網站搜尋能見度的開關 |
| **自建網站或自租主機** | 網站根目錄中的一個文字檔案 | 把檔案上載到子資料夾，爬蟲不會到那裡找 |
| **Cloudflare 或其他 CDN** | 不在 robots.txt，而是在爬蟲或 AI 爬蟲設定中 | 一鍵封鎖 AI 爬蟲的功能，會凌駕 robots.txt 所允許的範圍 |

## 按損害程度排列的錯誤

這是我們編輯團隊的排名：對一間想被找到的商戶來說，每種錯誤的代價有多大。

::ranking-table
---
title: "robots.txt 和爬蟲的錯誤（編輯評估）"
scoreLabel: "損害程度"
headers: ["常見程度", "是否容易發現"]
rows:
  - name: "開發或測試階段留下的全站 Disallow: /"
    score: 98
    cells: ["常見", "用檢查工具很容易"]
  - name: "CDN 或防火牆封鎖了 AI 爬蟲和不明爬蟲"
    score: 90
    cells: ["常見", "困難：在 robots.txt 中看不出來"]
  - name: "本來只想封鎖訓練，卻封鎖了搜尋爬蟲（OAI-SearchBot、PerplexityBot）"
    score: 84
    cells: ["常見", "用檢查工具很容易"]
  - name: "/robots.txt 出現伺服器錯誤或重新導向循環"
    score: 78
    cells: ["偶爾", "中等"]
  - name: "規則寫在錯誤的子網域檔案中"
    score: 62
    cells: ["偶爾", "中等"]
  - name: "檔案超過 500 KiB，令後面的規則被忽略"
    score: 40
    cells: ["罕見", "中等"]
---
::

## 容易令人出錯的規則

1. **每個 user-agent 一個群組**。爬蟲會跟從點名提到它、而且最具體的那個群組。如果 `GPTBot` 有自己的群組，`*` 的規則就不再適用於它。
2. **規則的先後次序並不起決定作用**。相符而最長的規則優先；如果長度相同，則 `Allow` 優先。
3. **留空的 `Disallow:` 代表全部允許**。`Disallow: /` 則封鎖全部。
4. **每個子網域都需要自己的檔案**。`shop.yourdomain.com/robots.txt` 是另一個獨立的檔案。
5. **不要靠 robots.txt 來保安**。被 robots.txt 封鎖的網頁，仍然可以被連結，也可以被人看到。
6. **robots.txt 封鎖的是爬取，不是索引**。想讓某個網頁不出現在搜尋結果中，要在爬蟲能夠到達的網頁上使用 `noindex` 規則。

## 爬蟲被封鎖的另一個地方：你的防火牆或 CDN

很多網站沒有任何 robots.txt 規則，卻封鎖了 AI 爬蟲。保安外掛程式、網絡應用程式防火牆和 CDN 都可能對不明爬蟲提出驗證或直接拒絕，有些 CDN 更提供一鍵封鎖 AI 爬蟲的功能，新網站可能預設已開啟。如果檢查工具顯示「已允許」，但助手仍然無法讀取你的網頁，請查看：

- 你的 CDN 或防火牆中的爬蟲或 AI 爬蟲設定。
- 設有爬蟲防護功能的 WordPress 保安外掛程式。
- 主機層面的請求頻率限制或按國家封鎖的設定。

## 確認設定生效

::process-steps
---
title: "四步檢查"
items:
  - title: "打開你的 robots.txt"
    body: "在瀏覽器開啟 https://yourdomain.com/robots.txt 並細閱內容。如果看到的是一個 HTML 頁面，即表示檔案不存在。"
  - title: "使用檢查工具"
    body: "用免費的 AI 爬蟲檢查工具，查看每個爬蟲對你首頁的狀態。"
  - title: "檢查伺服器記錄"
    body: "在記錄中查找爬蟲的名稱，確認它們有到訪，而且得到正常的回應。"
  - title: "測試一個助手"
    body: "請一個有搜尋功能的助手總結你網站上的某個網頁，看看它能否讀取。"
---
::

## 下一步

想了解另一個常有人問起的檔案，請閱讀 [llms.txt 解說](/learn/llms-txt-explained)；想掌握全局，請閱讀 [AI 助手如何決定推薦誰](/learn/how-ai-assistants-choose-who-to-recommend)。
