---
title: "Google Analytics 4 設定指南：逐步操作說明"
description: "建立 Google Analytics 4 資源，將網站新增為資料串流，在 Shopify、Wix 或 WordPress 上安裝代碼，再確認系統已記錄每次造訪。"
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 7
paths: ["platform:7"]
takeaways:
  - "Google Analytics 4（GA4）是 Google 的免費工具，會計算您的網站的每一次造訪，並告訴您每一次是從哪裡來的。"
  - "一共 4 個步驟：建立資源、將網站新增為網站資料串流、安裝 Google 代碼，再查看「即時」報表。"
  - "Analytics 只會從安裝代碼那天開始計算造訪，在那之前的完全看不到，所以越早設定越好。"
  - "建立資料串流時，請一字不差地輸入您的網站網址：PostingExpress.ai 就是靠這個網址找到您的資源。"
faq:
  - q: "Google Analytics 4 是免費的嗎？"
    a: "是的。標準版是免費的，對小型企業來說已經綽綽有餘。"
  - q: "Search Console 和 Analytics 有什麼不同？"
    a: "Search Console 顯示的是點擊之前在 Google 上發生的事：哪些搜尋顯示了您的網站。Analytics 顯示的是點擊之後的事：每一次造訪，不管是來自 Google、社群媒體、AI 助理、電子郵件，還是其他任何地方。"
  - q: "評估 ID 是什麼？"
    a: "它是您的網站資料串流的編號，開頭是 G-。把它貼到 Shopify、Wix 或 WordPress 外掛裡，它們就會把造訪資料傳送到您的資源。"
  - q: "多快可以看到造訪資料？"
    a: "Google 表示，資料最多可能要 30 分鐘才會開始收集。「即時」報表在幾分鐘內就會顯示造訪，完整的報表則可能需要 24 到 48 小時。"
  - q: "可以看到安裝代碼之前的造訪嗎？"
    a: "不行。Analytics 是從安裝代碼那天才開始計算的。"
  - q: "PostingExpress.ai 會拿我的 Analytics 做什麼？"
    a: "系統僅讀取以下統計數據：造訪次數、造訪從哪裡來，以及有多少是來自 ChatGPT、Perplexity 這類 AI 助理。系統不會修改 Analytics 中的任何資料或設定。"
related: ["google-search-console-setup", "measure-ai-visibility", "what-is-seo", "seo-vs-geo"]
cta:
  text: "貼上網站連結，即可免費查看 Google 和 AI 助理如何解讀您的網站。"
  button: "免費檢查我的網站"
translatedFrom: "d16e692037b40dd3"
---

**Google Analytics 4**（簡稱 GA4）是 Google 的免費工具，會計算您的網站的造訪次數，並告訴您每一次造訪是從哪裡來的：Google、社群媒體、電子郵件，或是 ChatGPT 這類 AI 助理。本指南以 4 個步驟說明初始設定流程，再介紹如何將服務連結至 PostingExpress.ai。

若主控台顯示「已經設定好 Google Analytics 4 了嗎？」，請按照本指南完成設定，並在最後一步返回主控台按下「連結」。

## Search Console 還是 Analytics：我需要哪一個？

兩個都要。它們回答的是不同的問題，而且只要登入 Google 一次，就能把兩者都連結到 PostingExpress.ai。

| | Google Search Console | Google Analytics 4 |
|---|---|---|
| **計算什麼** | 在 Google 上顯示了您的網站的搜尋 | 您的網站的每一次造訪，不管從哪裡來 |
| **會顯示 AI 助理帶來的造訪** | 不會 | 會 |
| **需要在網站上放程式碼** | 只要一次，用來驗證網站擁有權 | 需要，每個網頁都要有 Google 代碼 |
| **何時開始計算** | 從您把網站加進去的時候 | 從安裝代碼的時候 |

如果您還沒設定 Search Console，也請照著[我們的 Search Console 教學](/learn/google-search-console-setup)做。

## 事前準備

| 您需要 | 原因 |
|---|---|
| 一個 Google 帳號 | Analytics 與 Google 帳號相連。建議使用與 Search Console 相同的帳號。 |
| 一個已發布的網站 | 網站如果還沒公開，裝了代碼也沒有造訪可以計算。 |
| 能登入網站後台 | 用來貼上您的評估 ID，或是安裝外掛。 |
| 完整且正確的網站網址 | 步驟 2 建立資料串流時會用到。 |

## 步驟 1：建立帳戶和資源

在 Analytics 裡，「帳戶」代表您的商家，「資源」則代表一個網站。

::process-steps
---
items:
  - title: "開啟 Google Analytics"
    body: "前往 analytics.google.com 並登入。第一次使用時，請按下「開始測量」。如果您已經有帳戶，請開啟「管理」，按下「建立」，再選擇「資源」。"
  - title: "為帳戶命名"
    body: "填上您的商家名稱。資料共用的選項可以維持原樣，不想要的就取消勾選。如果您已經有帳戶，可以跳過這一步。"
  - title: "為資源命名"
    body: "填上您的網站名稱。選擇您的時區和幣別：報表會依照您在這裡選的時區來顯示。"
  - title: "描述您的商家"
    body: "選擇您的產業和商家規模，再選擇您想用 Analytics 做什麼。這只會影響 Google 優先顯示哪些報表。"
  - title: "按下「建立」"
    body: "接受 Google 的條款。接著 Google 會請您新增資料串流，也就是步驟 2。"
---
::

## 步驟 2：將網站新增為網站資料串流

資料串流就是造訪資料的來源。如果是網站，就叫做網站串流。

::process-steps
---
items:
  - title: "選擇「網站」"
    body: "Google 提供「iOS 應用程式」、「Android 應用程式」和「網站」三種。請選擇「網站」。"
  - title: "輸入您的網站網址"
    body: "輸入訪客使用的網址，例如 www.example.com，再為串流命名，例如「我的網站」。"
  - title: "保持開啟「加強型評估」"
    body: "它會自動幫您計算網頁瀏覽、捲動和外部連結的點擊，不需要再做其他設定。"
  - title: "按下「建立串流」"
    body: "Google 會顯示串流的詳細資料。請複製評估 ID：它的開頭是 G-。"
---
::

::callout{type="warning"}
請確認資料串流中的網址正確無誤。PostingExpress.ai 會比對 Analytics 資源中的網站串流網址與您的網站網址。若兩者不符，系統便無法找到對應的資源。
::

之後如果要再找評估 ID，請開啟**管理**，再到**資料串流**，然後點選您的串流。

## 步驟 3：在您的網站上安裝 Google 代碼

Google 代碼是一小段程式碼，負責將每次造訪的資訊傳送至 Analytics。安裝方式取決於建立網站所用的平台。

### Shopify

::process-steps
---
items:
  - title: "安裝 Google & YouTube"
    body: "在 Shopify App Store 搜尋 Google & YouTube 並安裝。這是 Google 自己推出的免費應用程式。"
  - title: "開始設定 Analytics"
    body: "從「銷售管道」開啟這個應用程式。找到詢問您是否只想設定 Google Analytics 4 的那個區塊，按下 Get started（開始使用）。"
  - title: "選擇您的資源"
    body: "用步驟 1 的 Google 帳號登入，從清單中選擇您的資源，按下 Connect（連結），再按下 Confirm（確認）。"
---
::

您的商店必須對外開放：Shopify 表示，商店處於不公開的狀態時，Analytics 無法計算造訪。

### Wix

Wix 網站要先升級到 Premium 方案，並連結您自己的網域，才能把造訪資料傳送到 Analytics。

::process-steps
---
items:
  - title: "開啟 Marketing Integrations（行銷整合）"
    body: "在您的 Wix 主控台前往「設定」，選擇 Marketing Integrations。"
  - title: "連結 Google Tag"
    body: "在 Google Tag 底下按下 Connect（連結），再按下 Add Google Tag ID。"
  - title: "貼上您的評估 ID"
    body: "貼上步驟 2 那組 G- 開頭的評估 ID，前面不要留空格，再按下「儲存」。"
---
::

### WordPress

- **快速做法**：安裝免費的 **Site Kit by Google** 外掛（依序點選「外掛」、「安裝外掛」，再搜尋 Site Kit）。在設定過程中，勾選連結 Google Analytics 的選項，並選擇您的資源。如果 Site Kit 已經設定好了，請開啟 **Site Kit**，再到**設定**，然後點選 **Connect More Services**（連結更多服務）。
- **使用其他外掛**：許多 SEO 外掛和分析外掛都有填寫評估 ID 的欄位。把 `G-` 開頭的評估 ID 貼進去並儲存。

請僅選用一種安裝方式。在同一網站安裝兩個代碼會導致每次造訪重複計算。

### 其他任何網站

在 Analytics 開啟**管理**，再到**資料串流**，點選您的串流，接著點選**查看代碼操作說明**，再選**手動安裝**。複製整段程式碼，貼到您的網站每個網頁開頭的 head 標籤正後方。如無法自行編輯程式碼，請將這份說明轉交網站開發人員。

## 步驟 4：確認設定是否生效

1. 用另一個分頁或手機打開您的網站，瀏覽兩至三個網頁。
2. 在 Analytics 開啟**報表**，再到**即時**。
3. 幾分鐘內，您應該會看到至少一位訪客：那就是您自己。

根據 Google 的說明，安裝代碼後可能需等候最多 30 分鐘，系統才會開始收集資料。

::callout{type="tip"}
如果您的網站會顯示 Cookie 同意橫幅，沒有按下接受的訪客通常不會被計算。這樣一來，Analytics 顯示的造訪次數會比實際少。這是正常的。
::

## 步驟 5：將 Analytics 連結至 PostingExpress.ai

1. 在您的 PostingExpress.ai 主控台，按下設定步驟裡的**連結 Analytics**，或是「整合服務」頁面上的**連結**。
2. 選擇您在步驟 1 使用的同一個 Google 帳號。
3. 在 Google 的權限畫面上，保持勾選 Analytics 的選項，再按下**繼續**。

這和 Search Console 用的是同一個 Google 登入，所以只要兩個選項都保持勾選，登入一次就能同時連結兩者。我們僅讀取統計數據，不會修改 Analytics 中的任何資料或設定。

**資源在另一個 Google 帳號裡嗎**？用擁有該資源的帳號開啟 Analytics，前往**管理**，再到**資源存取權管理**，新增您用來連結 PostingExpress.ai 的那個 Google 帳號的電子郵件地址，並把角色設為**檢視者**。「檢視者」就夠了，因為我們只會讀取。

## 設定完成後會看到什麼

| 時間 | 您會看到什麼 |
|---|---|
| 30 分鐘內 | 「即時」報表裡會出現您自己的造訪。 |
| 24 到 48 小時後 | 第一整天的資料會出現在 Analytics 的標準報表裡。 |
| 在 PostingExpress.ai | 您的「流量與競爭對手」頁面會顯示最近 28 天的資料：每一次造訪、造訪從哪裡來，以及有多少是來自 AI 助理。 |
| 永遠看不到 | 安裝代碼之前的造訪。 |

## 疑難排解

| 問題 | 可能的原因 | 建議做法 |
|---|---|---|
| 「即時」報表裡沒有人 | 代碼沒有裝在已上線的網站上，或是您拒絕了 Cookie 同意橫幅 | 重新檢查步驟 3，自己造訪時接受 Cookie，再等 30 分鐘 |
| 每一次造訪都被算成兩次 | 代碼裝在兩個地方 | 留下一個，移除另一個 |
| PostingExpress.ai 找不到您的網站的資源 | 資料串流的網址不符，或是資源在另一個 Google 帳號裡 | 到「管理」的「資料串流」修正網址，或是把您的帳號新增為「檢視者」 |
| 數字比您預期的低很多 | 拒絕 Cookie 的訪客不會被計算 | 無須調整：請比較本月與上月的數據，避免與其他工具的數據直接比較 |

## 設定檢查清單

::checklist
---
title: "Google Analytics 4 設定完成"
items:
  - "我有一個 Analytics 帳戶，也為我的網站建立了一個資源。"
  - "網站資料串流裡的網址和我的網站網址完全一致。"
  - "Google 代碼只安裝了一次，而且每個網頁都有。"
  - "我在「即時」報表裡看到了自己的造訪。"
  - "Analytics 已用同一個 Google 帳號連結到 PostingExpress.ai。"
---
::

## 下一步

兩項工具均完成連結後，主控台便會顯示使用者的搜尋字詞及造訪網站後的行為。如果想追蹤 AI 助理提及商家的頻率（這是 Analytics 看不到的），請閱讀[如何衡量您的 AI 能見度](/learn/measure-ai-visibility)。尚未使用 PostingExpress.ai？可在 [SEO 與 GEO 範例報告](/results)中查看主控台和報告的樣貌。
