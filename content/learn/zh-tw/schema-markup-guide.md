---
title: "Schema 標記教學：給 Google 和 AI 看的結構化資料"
description: "Schema 標記（JSON-LD）是什麼？商家、商品、常見問題（FAQ）或文章各該用哪種類型？附上可直接複製貼上的範例和測試方法。"
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:5", "platform:4"]
takeaways:
  - "Schema 標記是一段程式碼，用一套共通的詞彙（schema.org）陳述網頁上的事實，讓機器不必用猜的。"
  - "JSON-LD 是 Google 推薦的格式，可直接貼入網頁，不會改變網頁外觀。"
  - "先從 Organization 或 LocalBusiness 開始，再加上 Product、Article 和 BreadcrumbList。只標記網頁上看得到的內容。"
  - "Schema 不保證您會得到複合式搜尋結果（rich results）或被 AI 提及。有些類型（例如 FAQ 和 HowTo），Google 現在只在少數情況下顯示。"
faq:
  - q: "加 schema 一定要找工程師嗎？"
    a: "不一定。您可以用我們免費的結構化資料標記產生器產生程式碼，再貼到網頁裡，或貼到您所用平台的自訂程式碼欄位。WordPress 的 SEO 外掛和 Shopify 的應用程式也能幫您加上。"
  - q: "Schema 能提升排名嗎？"
    a: "Google 表示結構化資料不是直接的排名因素，但它能幫助 Google 理解網頁，也能讓您有資格獲得複合式搜尋結果。它還能讓 AI 系統讀到更清楚的事實。"
  - q: "schema 能否包含網頁未顯示的內容？"
    a: "不可。Google 的指南要求標記必須與網頁可見內容一致。標記隱藏或不實的資訊，可能招來人工處罰（manual action）。"
  - q: "在地商家最適合用哪一種類型？"
    a: "使用 LocalBusiness，或更明確的子類型，例如 Restaurant、Dentist 或 Store，並填上地址、電話、營業時間和您的網站。"
  - q: "如何測試 schema？"
    a: "用 Google 的 Rich Results Test 檢查是否符合複合式搜尋結果的資格，用 validator.schema.org 上的 Schema Markup Validator 檢查一般語法。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "what-is-seo"]
cta:
  text: "不確定哪些網頁缺少 schema 嗎？立即免費檢查網站。"
  button: "免費檢查我的網站"
translatedFrom: "833ef0b54e9a8263"
---

**Schema 標記**又稱結構化資料，是一小段程式碼，用搜尋引擎和 AI 系統共通的詞彙，描述網頁上的事實（您是誰、賣什麼、營業時間、價格、您回答了哪些問題）。這套詞彙叫做 schema.org，建議使用的格式是 **JSON-LD**。

沒有 schema 時，機器得從您的文字自己推斷「週一至週五 9 點到 6 點營業」指的是營業時間。有了 schema，您就能直接告訴它。

## 為什麼它對 SEO 和 GEO 很重要

| 好處 | schema 的作用 |
|---|---|
| **理解** | 搜尋引擎和 AI 系統不用猜，就能讀懂您的事實 |
| **複合式搜尋結果（rich results）** | 有些類型能讓您的搜尋結果有資格以更豐富的方式呈現，例如顯示商品價格和評分 |
| **明確的實體** | 把您的網頁連結到同一個商家或人物，有助於獲得 AI 推薦 |
| **一致性** | 名稱、地址、電話和網址（URL）都有一個清楚、結構化的唯一依據 |

Schema 不是魔法。Google 表示結構化資料不是直接的排名因素，也沒有任何標記能保證您得到複合式搜尋結果或被 AI 提及。

## 標記格式範例

這是一家在地商家的 JSON-LD。它放在網頁的 script 標籤裡，訪客看不到。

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

您可以用[免費的結構化資料標記產生器](/tools/schema-generator)，不必寫程式碼就做出這段內容。

## 該用哪一種類型

| 您的網頁 | Schema 類型 | 主要屬性 |
|---|---|---|
| 整間公司 | `Organization` | 名稱、網址、標誌、聯絡方式、社群帳號 |
| 在地商家 | `LocalBusiness` 或其子類型 | 地址、電話、營業時間、價格範圍 |
| 商品頁 | `Product` + `Offer` | 名稱、圖片、品牌、價格、幣別、庫存狀態、評價 |
| 部落格文章或教學 | `Article`（或 `BlogPosting`） | 標題、作者、datePublished、dateModified、圖片 |
| 問答頁面 | `FAQPage` | 問題和採納的答案 |
| 導覽路徑 | `BreadcrumbList` | 每一層的位置、名稱、網址 |
| 人物（作者） | `Person` | 姓名、職稱、個人檔案連結 |
| 活動 | `Event` | 名稱、開始日期、地點、售票資訊 |
| 食譜、課程、影片 | `Recipe`、`Course`、`VideoObject` | 各類型專屬的細節 |

## 撰寫 schema 的三種方式

| 格式 | 這是什麼 | 我們的看法 |
|---|---|---|
| **JSON-LD** | 一個獨立的 script 區塊，和網頁版面分開 | Google 推薦；最容易撰寫、測試和維護 |
| **Microdata** | 加在看得到的 HTML 標籤裡的屬性 | 可以用，但會和網頁設計糾纏在一起，很難維護 |
| **RDFa** | 另一種以屬性為基礎的格式 | 對小型網站來說，很少是合適的選擇 |

## 先加哪種 schema？小型企業的優先順序

從最上面開始，做到沒有適用的網頁為止。分數是我們編輯部針對一般小型企業網站所做的價值評估。

::ranking-table
---
title: "值得優先加上的 schema 類型（編輯部評估）"
scoreLabel: "優先度"
headers: ["最適合", "投入心力", "主要好處"]
rows:
  - name: "LocalBusiness（或更明確的子類型）"
    score: 94
    cells: ["商店、診所、餐廳、服務業", "低", "讓搜尋和 AI 清楚知道名稱、地址、電話、營業時間"]
  - name: "Organization"
    score: 88
    cells: ["所有企業", "低", "一個清楚的身分：名稱、標誌、各平台帳號"]
  - name: "Product 搭配 Offer"
    score: 84
    cells: ["網路商店", "中", "機器讀得懂的價格、庫存狀態和評分"]
  - name: "BreadcrumbList"
    score: 70
    cells: ["有多層結構的網站", "低", "搜尋結果中顯示更清楚的路徑"]
  - name: "Article"
    score: 64
    cells: ["部落格和教學", "低", "明確標出作者和日期"]
  - name: "FAQPage"
    score: 58
    cells: ["有真實問答的網頁", "低", "向機器說明問答內容（複合式搜尋結果的顯示有限）"]
  - name: "Person（作者）"
    score: 52
    cells: ["由專家主筆的內容", "低", "有助於建立信任，也讓實體更明確"]
note: "對 AI 回答的好處說得通，但沒有任何 AI 業者證實過。對搜尋的價值，則取決於 Google 目前對複合式搜尋結果的支援情況。"
---
::

## 商品範例

網路商店可以這樣描述一項商品。每一個值都必須和訪客在網頁上看到的一致。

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

## 各類網頁該放什麼

| 網頁類型 | 必備項目 | 如有資料可加入的項目 | 僅在屬實時才可加入的項目 |
|---|---|---|---|
| **首頁** | Organization 的名稱、網址、標誌 | 社群帳號連結、聯絡方式 | 您拿不出來給人看的獎項和評分 |
| **聯絡或門市據點頁** | LocalBusiness 的名稱、地址、電話 | 營業時間、價格範圍、地圖連結 | 您其實沒有服務到的地區 |
| **商品頁** | Product 的名稱、圖片，Offer 的價格和幣別 | 品牌、SKU、庫存狀態、評價 | 網頁上看不到的評價分數 |
| **教學或部落格文章** | Article 的標題、日期、作者 | 圖片、發布者 | 沒有實際撰寫的作者 |
| **FAQ 區塊** | 與頁面顯示完全相同的問題和答案文字 | 該頁面區塊的連結 | 訪客看不到的問題 |

## Google 現在還會顯示什麼

Google 會調整它顯示哪些複合式搜尋結果。兩個常見的例子：

| 類型 | 現況（請查閱 Google 最新的說明文件） |
|---|---|
| FAQ 複合式搜尋結果 | 自 2023 年 8 月起，只會顯示在知名、具權威性的政府和健康類網站 |
| HowTo 複合式搜尋結果 | 已於 2023 年 9 月從 Google 搜尋中移除 |
| Product、Review snippets、Breadcrumb、Article | 多數情況下仍然支援 |

即使沒有顯示複合式搜尋結果，正確的標記還是能向機器說明您的內容，而網頁上看得到的 FAQ 和步驟，對讀者和讀取網頁的 AI 系統也一樣有用。

## 寫好標記的七條規則

::checklist
---
title: "Schema 規則"
items:
  - "只標記訪客在該網頁上看得到的內容。"
  - "使用最貼切、最明確的類型（用 Dentist，而不是 LocalBusiness）。"
  - "填好該類型的必要屬性和建議屬性；不知道的就略過，不要用猜的。"
  - "各個值要和網頁、以及您在其他地方的登錄資料完全一致（名稱、地址、電話、價格）。"
  - "使用絕對網址和 ISO 格式的日期（2026-12-08）。"
  - "價格、營業時間或庫存有變動時，記得跟著更新。"
  - "發布前後都要驗證。"
---
::

## 常見錯誤

| 錯誤 | 為什麼是問題 | 修正方式 |
|---|---|---|
| 標記網頁上沒有的內容 | 違反指南；有被人工處罰的風險 | 只描述看得到的內容 |
| 造假或自己寫的評價分數 | 會誤導他人，也違反指南 | 只使用真實、看得到的評價 |
| 價格或營業時間不一致 | 可能導致機器和顧客誤判 | 使用與網頁相同的資料產生 schema |
| 重複、互相衝突的區塊 | 外掛和佈景主題可能都各自加了 schema | 每種類型只保留一個來源；檢查網頁原始碼 |
| JSON 格式無效（少了逗號或引號） | 整個區塊都會被忽略 | 用 Schema Markup Validator 驗證 |

## 如何加到網站上

| 平台 | 做法 |
|---|---|
| 任何網站 | 把 script 區塊貼到網頁的 head 或 body 裡，或貼到「custom code」（自訂程式碼）欄位 |
| WordPress | 使用 Yoast SEO 或 Rank Math 這類 SEO 外掛，或是可在頁首和頁尾插入程式碼的外掛 |
| Shopify | 許多佈景主題已內建商品 schema；想加更多，可以編輯佈景主題或使用應用程式 |
| Wix | 視方案而定，使用 SEO 工具中的結構化資料選項，或自訂程式碼 |

## 如何測試

::process-steps
---
title: "三個步驟完成測試"
items:
  - title: "Rich Results Test"
    body: "把網頁的網址或程式碼貼到 Google 的 Rich Results Test，確認網頁符合哪些複合式搜尋結果的資格，以及是否存在錯誤。"
  - title: "Schema Markup Validator"
    body: "validator.schema.org 會檢查任何 schema 類型的語法和詞彙，不限於 Google 支援的類型。"
  - title: "Search Console"
    body: "Google 爬取您的網頁之後，Enhancements（強化項目）報告會列出整個網站的錯誤和警告。"
---
::

## Schema 與 AI 回答：我們知道的和不知道的

有些人認為 schema 標記是讓內容獲 AI 回答引用的捷徑。實際效果較為有限，投入時間之前應先了解其作用與限制。

**確定的部分**：結構化資料讓任何讀取網頁的機器，都能毫無歧義地理解上面的事實。搜尋引擎可以確認某個數字是價格、某個日期是營業時間。這樣一來，您的資訊顯示在地圖、複合式搜尋結果和知識面板時，就比較不會出錯，而 AI 產品經常取用這些來源。

**說得通但尚未證實的部分**：AI 助理會先讀網頁文字，而且沒有任何業者公開表示，結構化資料能提高在回答中被點名的機率。加上它的理由是：清楚、一致的事實比較容易擷取，也比較容易和其他來源交叉比對。請把它當成一項成本不高的投入，而不是單靠它就能見效的槓桿。

**不正確的部分**：標記無法讓內容薄弱的網頁獲得排名，不能補上網頁上沒有的事實，捏造的評分還可能招來懲罰。如果看得到的網頁本身內容單薄或前後矛盾，再完美的 schema 也救不了它。

實務上的結論是：先把網頁文字寫清楚，再加上 schema 來佐證，讓兩者說的是同一件事。我們的免費產生器可以做出最常用的區塊，我們的網站檢查則會標出缺少這些區塊的網頁。

## 小型網站的五步驟例行流程

1. **列出您的網頁類型**。多數小型網站都有首頁、聯絡或門市據點頁、幾個服務或商品頁，以及幾篇教學。
2. **替每種網頁類型配上一種 schema 類型**：參考上方的表格，從優先度最高的幾列開始。
3. **產生程式碼**：可以用[免費的結構化資料標記產生器](/tools/schema-generator)，也可以讓您的 SEO 外掛或佈景主題代勞。每個欄位都照網頁本身的內容填寫，這樣各個值才會一致。
4. **用兩種方式測試**。用 Rich Results Test 檢查 Google 的功能，用 Schema Markup Validator 檢查一般語法。先修正錯誤，再處理與您有關的警告。
5. **在行事曆上設個提醒**。價格、營業時間和庫存一有變動就檢查一次，並且每一季做一次完整檢查。

## 下一步

先用[免費的結構化資料標記產生器](/tools/schema-generator)做出您的第一個區塊，再閱讀 [AI 助理如何選擇推薦對象](/learn/how-ai-assistants-choose-who-to-recommend)，了解結構化的事實在其中扮演什麼角色。不確定哪些頁面缺少 schema 標記？[免費網站檢查](/free-check)會檢視您的整個網站，並告訴您答案。
