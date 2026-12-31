---
title: "Google Analytics 4 設定教學：一步一步教你做"
description: "建立 Google Analytics 4 資源，把你的網站新增為資料串流，在 Shopify、Wix 或 WordPress 安裝標籤，再確認到訪次數已計算在內。"
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 7
paths: ["platform:7"]
takeaways:
  - "Google Analytics 4（GA4）是 Google 的免費工具，會計算你網站的每一次到訪，並顯示每次到訪從哪裏來。"
  - "一共 4 個步驟：建立資源、把你的網站加為網站資料串流、安裝 Google 標籤，以及查看 Realtime（即時）報告。"
  - "Analytics 只會由安裝標籤當天開始計算到訪，之前的數據一概無法顯示，所以越早設定越好。"
  - "建立資料串流時，網址要輸入得完全正確：PostingExpress.ai 就是靠這個網址找出你的資源。"
faq:
  - q: "Google Analytics 4 是免費的嗎？"
    a: "是的。標準版是免費的，對中小企來說已經足夠。"
  - q: "Search Console 和 Analytics 有甚麼分別？"
    a: "Search Console 顯示的是點擊之前在 Google 上發生的事：哪些搜尋顯示了你的網站。Analytics 顯示的是點擊之後的事：每一次到訪，不論來自 Google、社交媒體、AI 助手、電郵還是其他地方。"
  - q: "甚麼是 Measurement ID（評估 ID）？"
    a: "它是你網站資料串流的代碼，以 G- 開頭。把它貼到 Shopify、Wix 或 WordPress 外掛程式，它們就會把到訪記錄傳送到你的資源。"
  - q: "多久之後會看到到訪？"
    a: "Google 表示，最長可能要 30 分鐘才開始收集數據。Realtime（即時）報告會在幾分鐘內顯示到訪，完整的報告則可能需要 24 至 48 小時。"
  - q: "可以看到安裝標籤之前的到訪嗎？"
    a: "不可以。Analytics 由安裝標籤當天才開始計算。"
  - q: "PostingExpress.ai 會怎樣使用我的 Analytics？"
    a: "只會讀取你的數字：到訪次數、訪客從哪裏來，以及有多少來自 ChatGPT 和 Perplexity 等 AI 助手。它絕不會更改你 Analytics 裏的任何東西。"
related: ["google-search-console-setup", "measure-ai-visibility", "what-is-seo", "seo-vs-geo"]
cta:
  text: "想知道你的網站今天在 Google 和 AI 助手眼中是甚麼樣子？貼上你的連結，免費檢查一次。"
  button: "免費檢查我嘅網站"
translatedFrom: "e42e057f05485b31"
---

**Google Analytics 4**（簡稱 GA4）是 Google 的免費工具，會計算你網站的到訪次數，並顯示每次到訪從哪裏來：Google、社交媒體、電郵，還是 ChatGPT 這類 AI 助手。本教學會帶你用 4 個步驟由零開始完成設定，然後說明如何把它連接到 PostingExpress.ai。

如果控制台問你「您是否已為網站設定 Google Analytics 4？」，跟着這一頁做就可以了。做到最後一步時，再回到控制台按「連接」。

## Search Console 還是 Analytics：我需要哪一個？

兩個都需要。它們回答的問題不同，而且只要登入 Google 一次，就可以把兩者都連接到 PostingExpress.ai。

| | Google Search Console | Google Analytics 4 |
|---|---|---|
| **計算甚麼** | 在 Google 上顯示了你網站的搜尋 | 你網站的每一次到訪，不論從哪裏來 |
| **顯示來自 AI 助手的到訪** | 不會 | 會 |
| **需要在網站加入程式碼** | 只需一次，用來證明網站是你的 | 需要，每個網頁都要有 Google 標籤 |
| **何時開始計算** | 把網站加進去的時候 | 安裝標籤的時候 |

如果你還未設定 Search Console，也請跟着[我們的 Search Console 教學](/learn/google-search-console-setup)做一次。

## 開始之前需要準備甚麼

| 你需要 | 原因 |
|---|---|
| 一個 Google 帳戶 | Analytics 是屬於 Google 帳戶的。可以的話，請用 Search Console 的同一個帳戶。 |
| 一個已發佈的網站 | 網站沒有公開，標籤就沒有到訪可以計算。 |
| 可以登入網站的管理後台 | 用來貼上你的 Measurement ID（評估 ID），或者安裝外掛程式。 |
| 你網站的準確網址 | 第 2 步建立資料串流時要用到。 |

## 第 1 步：建立帳戶和資源

在 Analytics 裏，「帳戶」（account）代表你的公司，「資源」（property）代表一個網站。

::process-steps
---
items:
  - title: "開啟 Google Analytics"
    body: "前往 analytics.google.com 並登入。第一次使用的話，按「Start measuring」（開始評估）。如果你已經有帳戶，就開啟「Admin」（管理），按「Create」（建立），再選「Property」（資源）。"
  - title: "為帳戶命名"
    body: "填上你的公司名稱。資料分享的方格可以保持原狀，也可以取消剔選你不想要的項目。如果你已經有帳戶，可以跳過這一步。"
  - title: "為資源命名"
    body: "填上你網站的名稱。選擇你的時區和貨幣：報告會按照你在這裏選的時區顯示。"
  - title: "描述你的業務"
    body: "選擇你的行業和業務規模，再選你想用 Analytics 來做甚麼。這只會影響 Google 優先顯示哪些報告。"
  - title: "按「Create」（建立）"
    body: "接受 Google 的條款。之後 Google 會請你新增資料串流，這就是第 2 步。"
---
::

## 第 2 步：把你的網站加為網站資料串流

資料串流（data stream）是到訪數據的來源。如果來源是網站，就是「網站資料串流」。

::process-steps
---
items:
  - title: "選擇「Web」（網站）"
    body: "Google 提供 iOS app、Android app 和 Web 三個選項，請選「Web」。"
  - title: "輸入你的網址"
    body: "輸入訪客使用的網址，例如 www.example.com，再為串流取一個名稱，例如「我的網站」。"
  - title: "保持開啟「Enhanced measurement」（加強型評估）"
    body: "它會自動替你計算網頁瀏覽、捲動和外部連結的點擊，不用再設定其他東西。"
  - title: "按「Create stream」（建立串流）"
    body: "Google 會顯示串流的詳細資料。請複製 Measurement ID：它以 G- 開頭。"
---
::

::callout{type="warning"}
請檢查資料串流裏的網址有沒有打錯字。PostingExpress.ai 會在你的 Analytics 資源當中，找出網站資料串流的網址與你網站相同的那一個。如果網址不同，我們就找不到。
::

日後想再找出 Measurement ID，可以開啟 **Admin**，再選 **Data streams**（資料串流），然後按你的串流。

## 第 3 步：在你的網站安裝 Google 標籤

Google 標籤（Google tag）是一小段程式碼，每次有人到訪，它都會通知 Analytics。加入的方法，視乎你的網站是用甚麼建立的。

### Shopify

::process-steps
---
items:
  - title: "安裝 Google & YouTube"
    body: "在 Shopify App Store 搜尋 Google & YouTube 並安裝。這是 Google 官方的免費應用程式。"
  - title: "開始設定 Analytics"
    body: "從「Sales channels」（銷售渠道）開啟這個應用程式。找到詢問你是否只想設定 Google Analytics 4 的部分，按「Get started」（開始使用）。"
  - title: "選擇你的資源"
    body: "用第 1 步的 Google 帳戶登入，從清單中選出你的資源，按「Connect」（連接），再按「Confirm」（確認）。"
---
::

你的網店必須對外開放：Shopify 表示，網店處於「private mode」（私人模式）時，Analytics 無法計算到訪。

### Wix

Wix 網站要先升級到 Premium 計劃，並連接自己的網域，才可以把到訪記錄傳送到 Analytics。

::process-steps
---
items:
  - title: "開啟「Marketing Integrations」"
    body: "在 Wix 控制台前往「Settings」（設定），然後選擇「Marketing Integrations」（市場推廣整合）。"
  - title: "連接 Google Tag"
    body: "在「Google Tag」下面按「Connect」（連接），再按「Add Google Tag ID」。"
  - title: "貼上你的 Measurement ID"
    body: "貼上第 2 步那個以 G- 開頭的代碼，前面不要有空格，然後按「Save」（儲存）。"
---
::

### WordPress

- **快捷方法**：安裝免費的 **Site Kit by Google** 外掛程式（依次選「Plugins」（外掛程式）、「Add New」，然後搜尋 Site Kit）。設定期間，剔選連接 Google Analytics 的方格，並選擇你的資源。如果 Site Kit 已經設定好，就開啟 **Site Kit**，再選 **Settings**，然後選 **Connect More Services**。
- **使用其他外掛程式**：很多 SEO 和分析外掛程式都有一個填寫 Measurement ID 的欄位。把以 `G-` 開頭的代碼貼到那裏並儲存。

只用一種方法就夠了。同一個網站有兩個標籤，每次到訪都會被計算兩次。

### 其他網站

在 Analytics 開啟 **Admin**，再選 **Data streams**，按你的串流，然後選 **View tag instructions**（查看標籤說明），再選 **Install manually**（手動安裝）。複製整段程式碼，貼到你網站每一個網頁開頭的 head 標籤後面。如果你不能自己編輯程式碼，就把這些說明傳給替你建立網站的人。

## 第 4 步：檢查是否運作正常

1. 在另一個分頁或你的手機上開啟你的網站，隨意瀏覽兩三個網頁。
2. 在 Analytics 開啟 **Reports**（報告），再選 **Realtime**（即時）。
3. 幾分鐘之內，你應該會看到至少一位訪客：那就是你自己。

Google 表示，安裝標籤之後，最長可能要 30 分鐘才開始收集數據，所以先等一會，不用急着擔心。

::callout{type="tip"}
如果你的網站會顯示 Cookie 橫額，不接受的訪客通常不會被計算。這樣 Analytics 顯示的到訪次數，就會比實際少。這是正常的。
::

## 第 5 步：把 Analytics 連接到 PostingExpress.ai

1. 在 PostingExpress.ai 控制台的設定步驟中按 **連接 Analytics**，或者在「整合服務」頁面按 **連接**。
2. 選擇你在第 1 步使用的同一個 Google 帳戶。
3. 在 Google 的授權畫面上，保持剔選 Analytics 的方格，然後按 **Continue**（繼續）。

這與 Search Console 使用同一個 Google 登入，所以只要保持剔選兩個方格，登入一次便可連接兩者。我們只會讀取你的數字，絕不會更改你 Analytics 裏的任何東西。

**資源在另一個 Google 帳戶裏**？用擁有該資源的帳戶開啟 Analytics，前往 **Admin**，再選 **Property access management**（資源存取權管理），加入你用來連接 PostingExpress.ai 的 Google 帳戶電郵地址，並給它 **Viewer**（檢視者）角色。Viewer 已經足夠，因為我們只會讀取。

## 之後會看到甚麼

| 時間 | 你會看到甚麼 |
|---|---|
| 30 分鐘內 | Realtime（即時）報告裏出現你自己的到訪。 |
| 24 至 48 小時後 | Analytics 的標準報告開始顯示第一整天的數據。 |
| 在 PostingExpress.ai | 你的「流量及對手」頁面會顯示過去 28 日的數字：每一次到訪、訪客從哪裏來，以及有多少來自 AI 助手。 |
| 永遠不會 | 安裝標籤之前的到訪。 |

## 如果出了問題

| 問題 | 可能的原因 | 解決方法 |
|---|---|---|
| Realtime 報告沒有顯示任何人 | 標籤還未加到已發佈的網站上，或者你拒絕了 Cookie 橫額 | 重新檢查第 3 步，自己到訪時接受 Cookie，再等 30 分鐘 |
| 每次到訪都被計算兩次 | 標籤在兩個地方都加了 | 保留一個，移除另一個 |
| PostingExpress.ai 找不到你網站的資源 | 資料串流的網址不同，或者資源在另一個 Google 帳戶裏 | 在「Admin」的「Data streams」更正網址，或者把你的帳戶加為 Viewer |
| 數字比你預期的低很多 | 拒絕 Cookie 的訪客不會被計算 | 不用處理：拿這個月與上個月比較，不要與其他工具的數字比較 |

## 你的設定清單

::checklist
---
title: "Google Analytics 4 設定完成"
items:
  - "我有一個 Analytics 帳戶，並為我的網站建立了一個資源。"
  - "網站資料串流的網址與我的網站完全一致。"
  - "Google 標籤只安裝了一次，而且每個網頁都有。"
  - "我在 Realtime（即時）報告裏看到自己的到訪。"
  - "Analytics 已用同一個 Google 帳戶連接到 PostingExpress.ai。"
---
::

## 下一步

兩個工具都連接好之後，你的控制台就會顯示人們搜尋甚麼，以及他們來到網站後做了甚麼。至於 AI 助手有多常提到你的商戶，Analytics 是看不到的；想追蹤的話，請閱讀[如何量度你的 AI 能見度](/learn/measure-ai-visibility)。
