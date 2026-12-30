---
title: "Schema 標記教學：給 Google 和 AI 看的結構化資料"
description: "甚麼是 schema 標記（JSON-LD）、商戶、產品、常見問題或文章各自該用哪種類型、可直接複製貼上的範例，以及如何測試。"
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:5", "platform:4"]
takeaways:
  - "Schema 標記是一段程式碼，用一套共通的詞彙（schema.org）陳述網頁上的事實，讓機器不用猜測。"
  - "JSON-LD 是 Google 推薦的格式。你只要把它貼到網頁裏，網頁的外觀不會有任何改變。"
  - "先做 Organization 或 LocalBusiness，然後是 Product、Article 和 BreadcrumbList。只標記網頁上看得見的內容。"
  - "Schema 不保證你會得到複合式搜尋結果（rich results）或被 AI 提及。部分類型（例如 FAQ 和 HowTo），Google 現在只在有限情況下才顯示。"
faq:
  - q: "加入 schema 一定要找開發人員嗎？"
    a: "不一定。你可以用我們的免費 schema 產生器產生程式碼，再貼到網頁上，或貼到你所用平台的自訂程式碼欄位。WordPress 的 SEO 外掛程式和 Shopify 的應用程式也可以代你加入。"
  - q: "Schema 能提升排名嗎？"
    a: "Google 表示結構化資料並非直接的排名因素，但它有助 Google 理解網頁，也能讓你符合資格顯示複合式搜尋結果。它還能讓 AI 系統讀到更清晰的事實。"
  - q: "網頁上沒有的東西，可以加 schema 嗎？"
    a: "不可以。Google 的指引要求標記必須與看得見的內容一致。標記隱藏或虛假的資料，可能招致人工處罰（manual action）。"
  - q: "本地商戶最適合用哪種類型？"
    a: "使用 LocalBusiness，或更具體的子類型，例如 Restaurant、Dentist 或 Store，並填上地址、電話、營業時間和你的網站。"
  - q: "怎樣測試 schema？"
    a: "用 Google 的 Rich Results Test 檢查是否符合複合式搜尋結果的資格，用 validator.schema.org 的 Schema Markup Validator 檢查一般語法。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "what-is-seo"]
cta:
  text: "不確定哪些網頁缺少 schema？免費檢查一次你的網站吧。"
  button: "免費檢查我嘅網站"
translatedFrom: "10b26cad0874fc47"
---

**Schema 標記**，又稱結構化資料，是一小段程式碼，用搜尋引擎和 AI 系統共通的詞彙，描述網頁上的事實（你是誰、賣甚麼、營業時間、價格、你回答了哪些問題）。這套詞彙叫 schema.org，而推薦使用的格式是 **JSON-LD**。

沒有 schema，機器只能從你的文字推斷「星期一至五 9 時至 6 時營業」是營業時間。有了 schema，你就可以直接說明。

## 為甚麼它對 SEO 和 GEO 都重要

| 好處 | Schema 如何幫上忙 |
|---|---|
| **理解** | 搜尋引擎和 AI 系統不用猜測，就能讀懂你的事實 |
| **複合式搜尋結果（rich results）** | 部分類型可讓你的搜尋結果符合資格，以更豐富的形式顯示，例如產品價格和評分 |
| **實體清晰** | 把你的網頁連繫到同一間企業或同一個人，有助 AI 推薦 |
| **一致性** | 為名稱、地址、電話和網址提供一個清晰、結構化的統一依據 |

Schema 並非魔法。Google 表示結構化資料並非直接的排名因素，也沒有任何標記能保證你得到複合式搜尋結果或被 AI 提及。

## 它是甚麼樣子的

這是一間本地商戶的 JSON-LD。它放在網頁的 script 標籤裏，訪客看不見。

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "CafeOrCoffeeShop",
  "name": "Blue Door Cafe",
  "url": "https://bluedoor.example",
  "telephone": "+852 1234 5678",
  "priceRange": "$$",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "12 Example Street",
    "addressLocality": "Mong Kok",
    "addressRegion": "Kowloon",
    "addressCountry": "HK"
  },
  "openingHours": ["Mo-Su 08:00-18:00"]
}
</script>
```

你可以用[免費 schema 產生器](/tools/schema-generator)製作，不用寫程式碼。

## 該用哪種類型

| 你的網頁 | Schema 類型 | 主要屬性 |
|---|---|---|
| 整間公司 | `Organization` | 名稱、網址、標誌、聯絡方式、社交平台專頁 |
| 本地商戶 | `LocalBusiness` 或其子類型 | 地址、電話、營業時間、價格範圍 |
| 產品頁面 | `Product` + `Offer` | 名稱、圖片、品牌、價格、貨幣、存貨狀況、評價 |
| 網誌文章或教學 | `Article`（或 `BlogPosting`） | 標題、作者、datePublished、dateModified、圖片 |
| 問答頁面 | `FAQPage` | 問題和採納的答案 |
| 導覽路徑 | `BreadcrumbList` | 每一層的位置、名稱和網址 |
| 人物（作者） | `Person` | 姓名、職銜、個人檔案連結 |
| 活動 | `Event` | 名稱、開始日期、地點、售票資料 |
| 食譜、課程、影片 | `Recipe`、`Course`、`VideoObject` | 各類型專屬的資料 |

## 編寫 schema 的三種方式

| 格式 | 是甚麼 | 我們的看法 |
|---|---|---|
| **JSON-LD** | 一段獨立的 script 區塊，與網頁版面分開 | Google 推薦；最容易編寫、測試和維護 |
| **Microdata** | 加在看得見的 HTML 標籤內的屬性 | 可行，但與網頁設計糾纏在一起，難以維護 |
| **RDFa** | 另一種以屬性為本的格式 | 對小型網站來說，很少是合適的選擇 |

## 先加哪種 schema？為中小企排好的優先次序

從最上面開始，直到再沒有合適的網頁為止。分數是我們編輯對一般中小企網站所得價值的評估。

::ranking-table
---
title: "值得優先加入的 schema 類型（編輯評估）"
scoreLabel: "優先度"
headers: ["最適合", "所需工夫", "主要好處"]
rows:
  - name: "LocalBusiness（或具體的子類型）"
    score: 94
    cells: ["商店、診所、餐廳、服務業", "低", "讓搜尋和 AI 清楚知道名稱、地址、電話和營業時間"]
  - name: "Organization"
    score: 88
    cells: ["所有企業", "低", "一個清晰的身份：名稱、標誌、社交平台專頁"]
  - name: "Product 連同 Offer"
    score: 84
    cells: ["網上商店", "中", "機器讀得懂的價格、存貨狀況和評分"]
  - name: "BreadcrumbList"
    score: 70
    cells: ["有多層結構的網站", "低", "搜尋結果顯示更清晰的路徑"]
  - name: "Article"
    score: 64
    cells: ["網誌和教學", "低", "清楚標明作者和日期"]
  - name: "FAQPage"
    score: 58
    cells: ["有真實問答的網頁", "低", "向機器說明問答內容（複合式搜尋結果有限）"]
  - name: "Person（作者）"
    score: 52
    cells: ["由專家主導的內容", "低", "有助建立信任和實體清晰度"]
note: "對 AI 答案的好處合乎情理，但未獲任何供應商證實。對搜尋的價值，則視乎 Google 目前支援哪些複合式搜尋結果。"
---
::

## 產品範例

網上商店可以這樣描述一件產品。每個數值都必須與訪客在網頁上看到的一致。

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Handmade ceramic mug, 350 ml",
  "image": "https://shop.example/images/mug.jpg",
  "brand": { "@type": "Brand", "name": "Example Studio" },
  "offers": {
    "@type": "Offer",
    "price": "180.00",
    "priceCurrency": "HKD",
    "availability": "https://schema.org/InStock",
    "url": "https://shop.example/products/ceramic-mug"
  }
}
</script>
```

## 各類網頁應包含甚麼

| 網頁類型 | 一定要有 | 有的話就加上 | 除非屬實，否則不要加 |
|---|---|---|---|
| **首頁** | Organization 的名稱、網址、標誌 | 社交平台專頁連結、聯絡方式 | 無法展示的獎項和評分 |
| **聯絡或位置頁面** | LocalBusiness 的名稱、地址、電話 | 營業時間、價格範圍、地圖連結 | 你其實沒有覆蓋的服務地區 |
| **產品頁面** | Product 的名稱、圖片，Offer 的價格和貨幣 | 品牌、SKU、存貨狀況、評價 | 網頁上看不見的評價評分 |
| **教學或網誌文章** | Article 的標題、日期、作者 | 圖片、發佈者 | 並非真正執筆的作者 |
| **常見問題部分** | 與網頁所顯示完全相同的問題和答案文字 | 通往該網頁部分的連結 | 訪客看不到的問題 |

## Google 現在還顯示甚麼

Google 會不時更改它顯示哪些複合式搜尋結果。兩個常見例子：

| 類型 | 狀況（請查看 Google 最新的說明文件） |
|---|---|
| FAQ 複合式搜尋結果 | 自 2023 年 8 月起，只會為知名、具權威的政府和健康網站顯示 |
| HowTo 複合式搜尋結果 | 已於 2023 年 9 月從 Google 搜尋中移除 |
| Product、Review snippets、Breadcrumb、Article | 很多情況下仍然支援 |

即使沒有顯示複合式搜尋結果，正確的標記仍然能向機器說明你的內容；而網頁上看得見的常見問題和步驟，對讀者和會讀取網頁的 AI 系統依然有用。

## 做好標記的七條規則

::checklist
---
title: "Schema 規則"
items:
  - "只標記訪客在該網頁上看得見的內容。"
  - "使用最貼切、最具體的類型（用 Dentist 而不是 LocalBusiness）。"
  - "填妥該類型的必填和建議屬性；不知道的就留空，不要猜。"
  - "數值要與網頁及你在其他地方的登記資料完全一致（名稱、地址、電話、價格）。"
  - "使用絕對網址和 ISO 格式的日期（2026-12-08）。"
  - "價格、營業時間或存貨有變時，要及時更新。"
  - "發佈前後都要驗證。"
---
::

## 常見錯誤

| 錯誤 | 為甚麼是問題 | 解決方法 |
|---|---|---|
| 標記網頁上沒有的內容 | 違反指引；有被人工處罰（manual action）的風險 | 只描述看得見的內容 |
| 虛假或自己寫的評價評分 | 有誤導成分，並違反指引 | 只使用真實、看得見的評價 |
| 價格或營業時間不一致 | 令機器和顧客都感到混亂 | 用與網頁相同的資料來產生 schema |
| 重複而互相矛盾的區塊 | 外掛程式和主題可能同時加入 schema | 每種類型只保留一個來源；檢查網頁原始碼 |
| JSON 無效（漏了逗號或引號） | 整個區塊會被忽略 | 用 Schema Markup Validator 驗證 |

## 怎樣加入

| 平台 | 做法 |
|---|---|
| 任何網站 | 把 script 區塊貼到網頁的 head 或 body，或貼到「自訂程式碼」欄位 |
| WordPress | 使用 Yoast SEO 或 Rank Math 等 SEO 外掛程式，或可在頁首和頁尾加入程式碼的外掛程式 |
| Shopify | 很多主題已內置產品 schema；如需更多，可以編輯主題或使用應用程式 |
| Wix | 視乎你的計劃，使用 SEO 工具中的結構化資料選項，或使用自訂程式碼 |

## 怎樣測試

::process-steps
---
title: "三步完成測試"
items:
  - title: "Rich Results Test"
    body: "把你的網頁網址或程式碼貼到 Google 的 Rich Results Test，看看它符合哪些複合式搜尋結果的資格，以及有沒有錯誤。"
  - title: "Schema Markup Validator"
    body: "validator.schema.org 會檢查任何 schema 類型的語法和詞彙，不限於 Google 支援的類型。"
  - title: "Search Console"
    body: "Google 爬取你的網頁之後，Enhancements（強化項目）報告會顯示整個網站的錯誤和警告。"
---
::

## Schema 與 AI 答案：我們知道甚麼，不知道甚麼

常有人把 schema 標記說成是打入 AI 答案的捷徑。實情沒有那麼神奇，在投入時間之前，先弄清楚這一點會有幫助。

**確定的事**。結構化資料讓任何讀取網頁的機器，都能毫不含糊地理解上面的事實。搜尋引擎可以確認某個數字是價格、某個日期是營業時間。這樣，當你的資料顯示在地圖、複合式搜尋結果和知識面板時，出錯的機會就會減少，而 AI 產品經常取用這些地方的資料。

**合理但未經證實的事**。AI 助手首先讀取的是網頁文字，而至今沒有任何供應商公開表示，結構化資料會提高在答案中被提及的機會。加入它的理由是：清晰、一致的事實較容易擷取，也較容易與其他來源互相核對。請把它當作一項成本不高的投入，而不要指望單靠它就能見效。

**不正確的說法**。標記不能令差劣的網頁取得排名，不能加入網頁上沒有的事實，而捏造的評分更可能招致懲罰。如果看得見的網頁內容單薄或自相矛盾，再完美的 schema 也救不了它。

實際的結論是：先把網頁文字寫清楚，再加入 schema 加以確認，讓兩者說的是同一件事。我們的免費產生器可以製作最常用的區塊，而我們的網站檢查會標示出缺少這些區塊的網頁。

## 小型網站的五步流程

1. **列出你的網頁類型**。大部分小型網站都有一個首頁、一個聯絡或位置頁面、幾個服務或產品頁面，以及幾篇教學。
2. **為每種網頁類型配對一種 schema 類型**：參照上表，由優先度最高的幾行開始。
3. **產生程式碼**：使用免費的 schema 產生器，或者讓你的 SEO 外掛程式或主題代為產生。每一欄都按網頁本身的內容填寫，數值才會一致。
4. **用兩種方法測試**。用 Rich Results Test 檢查 Google 的功能，用 Schema Markup Validator 檢查一般語法。先修正錯誤，再處理與你有關的警告。
5. **在行事曆設定提醒**。每當價格、營業時間和存貨有變，就檢查一次，並且每季做一次全面檢查。

## 下一步

用[免費 schema 產生器](/tools/schema-generator)製作你的第一個區塊，然後閱讀 [AI 助手如何決定推薦誰](/learn/how-ai-assistants-choose-who-to-recommend)，了解結構化的事實在當中扮演甚麼角色。
