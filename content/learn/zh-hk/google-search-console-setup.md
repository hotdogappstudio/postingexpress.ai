---
title: "Google Search Console 設定教學：一步一步教你做"
description: "把你的網站加入 Google Search Console，驗證擁有權，提交 Sitemap（網站地圖），再要求 Google 為你的網頁建立索引，Shopify、Wix 或 WordPress 網站都適用。"
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Google Search Console 是 Google 的免費工具，讓你知道人們搜尋甚麼而來到你的網站。設定大約需要 15 分鐘。"
  - "一共 4 個步驟：加入你的網站、證明網站是你的、提交 Sitemap，以及要求 Google 為最重要的網頁建立索引。"
  - "Shopify 和 Wix 的 Sitemap 位於 /sitemap.xml。WordPress 的位於 /wp-sitemap.xml；如果是由 SEO 外掛程式產生，則位於 /sitemap_index.xml。"
  - "先完成這些步驟，再把 Search Console 連接到 PostingExpress.ai，並用同一個 Google 帳戶登入，我們才能讀取你在 Google 的真實數字。"
faq:
  - q: "Google Search Console 是免費的嗎？"
    a: "是的。任何網站都可以免費使用，你只需要一個 Google 帳戶。"
  - q: "我的網站要有 Search Console 才會在 Google 出現嗎？"
    a: "不用。沒有它，Google 一樣找得到網站。Search Console 的作用，是讓你看到 Google 找到了甚麼、告訴 Google 你的 Sitemap 在哪裏，以及要求 Google 早一點為某個網頁建立索引。"
  - q: "要等多久才看到數字？"
    a: "Google 表示，加入網站幾天之後就會開始出現數據。訪客不多的新網站，起初可能只有很少數字。"
  - q: "應該選 Domain（網域）資源，還是 URL prefix（網址前置字元）資源？"
    a: "兩種都可以配合 PostingExpress.ai 使用。在 Shopify、Wix 和 WordPress 上，URL prefix 資源比較容易驗證。Domain 資源涵蓋你網址的所有版本，但你要到購買網域的公司那邊加入一項記錄。"
  - q: "我的 Sitemap 在哪裏？"
    a: "Shopify 和 Wix：在你的網址後面加上 /sitemap.xml。WordPress：試試 /wp-sitemap.xml；如果你用 Yoast SEO 或 Rank Math，就試 /sitemap_index.xml。"
  - q: "PostingExpress.ai 會怎樣使用我的 Search Console？"
    a: "只會讀取你的數字：點擊次數、你的網站出現了多少次，以及背後的搜尋字詞和網頁。它絕不會更改你 Search Console 裏的任何東西。"
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "不確定 Google 今天在你的網站看到甚麼？貼上你的連結，免費檢查一次。"
  button: "免費檢查我嘅網站"
translatedFrom: "ecdf934b968704fc"
---

**Google Search Console** 是 Google 為網站擁有人而設的免費工具。它會告訴你人們搜尋甚麼而來到你的網站、你的網頁在 Google 出現了多少次，以及 Google 讀取哪些網頁時遇到困難。本教學會帶你用 4 個步驟由零開始完成設定，然後說明如何把它連接到 PostingExpress.ai。

如果控制台問你「您是否已為網站設定 Google Search Console？」，跟着這一頁做就可以了。做到最後一步時，再回到控制台按「連接」。

## 開始之前需要準備甚麼

| 你需要 | 原因 |
|---|---|
| 一個 Google 帳戶 | Search Console 是屬於 Google 帳戶的。免費的 Gmail 帳戶就可以了。 |
| 一個已發佈的網站 | 如果網站要輸入密碼才看得到，或者還停留在「即將推出」頁面，Google 就無法驗證。 |
| 可以登入網站的管理後台 | 用來貼上 Google 提供的一行簡短程式碼，或者安裝外掛程式。 |
| 你網站的準確網址 | 包括 `https://`，以及有沒有 `www`，要與瀏覽器網址列顯示的完全一樣。 |

::callout{type="tip"}
請使用你的公司會長期保留的 Google 帳戶。如果是設計師或代理公司用他們自己的帳戶代為設定，事後請他們把你加為擁有人。
::

## 第 1 步：把你的網站加為資源

Search Console 把每個網站稱為一個「資源」（property）。

::process-steps
---
items:
  - title: "開啟 Search Console"
    body: "前往 search.google.com/search-console，用你的 Google 帳戶登入。"
  - title: "按「Add property」（新增資源）"
    body: "它在左上角的資源清單裏。第一次登入時，Google 會直接顯示這份表格。"
  - title: "選擇資源類型"
    body: "Google 提供兩種：Domain（網域）和 URL prefix（網址前置字元）。下面的表格可以幫你選擇。"
  - title: "輸入你的網址"
    body: "選 URL prefix 的話，請輸入包括 https:// 的完整網址。選 Domain 的話，只需輸入名稱，例如 example.com。"
  - title: "按「Continue」（繼續）"
    body: "Google 會列出幾種證明網站屬於你的方法。這就是第 2 步。"
---
::

| | URL prefix | Domain |
|---|---|---|
| **你要輸入的內容** | `https://www.example.com` | `example.com` |
| **涵蓋範圍** | 只有開頭與它完全相同的網址 | 所有版本：有或沒有 `www`，`http` 和 `https` 都包括 |
| **驗證方法** | 有幾種，包括在網站加入一行程式碼 | 只能在購買網域的公司加入一項記錄 |
| **最適合** | 想用最快方法的 Shopify、Wix 和 WordPress 用戶 | 可以更改網域設定的人 |

兩種類型都可以配合 PostingExpress.ai 使用。如果不確定，就選 URL prefix，然後開啟你的首頁，把瀏覽器顯示的網址一字不差地輸入。

## 第 2 步：證明網站是你的

Google 要先確認網站屬於你，才會讓你看它的數字。證明的方法，視乎你的網站是用甚麼建立的。

### Shopify

你的網店必須先對外開放：如果訪客仍然要輸入密碼才能進入，Google 就無法驗證。

::process-steps
---
items:
  - title: "複製 HTML 標籤"
    body: "在 Google 為 URL prefix 資源顯示的驗證畫面上，開啟「HTML tag」（HTML 標籤），然後按「Copy」（複製）。這個頁面先不要關閉。"
  - title: "開啟主題的程式碼"
    body: "在 Shopify 管理後台前往「Online Store」（網上商店）。在你的主題旁邊開啟選單，選擇「Edit code」（編輯程式碼）。"
  - title: "貼上標籤"
    body: "在「Layout」資料夾開啟 theme.liquid。在開頭的 head 標籤下面另起一行，貼上標籤，然後按「Save」（儲存）。"
  - title: "按「Verify」（驗證）"
    body: "回到 Search Console，按「Verify」。如果 Google 顯示錯誤，等 15 分鐘再按一次「Verify」。"
---
::

### Wix

Wix 網站要先升級到 Premium 計劃，並連接自己的網域，才可以通過 Google 驗證。

- **快捷方法**：在 Wix 控制台開啟「SEO Setup Checklist」（SEO 設定清單），完成第一個步驟，然後按 **Connect to Google**。Wix 會替你把網站加入 Search Console，並提交 Sitemap，所以你可以跳過第 3 步。
- **手動方法**：在 Google 為 URL prefix 資源顯示的驗證畫面上，開啟 **HTML tag** 並複製標籤。在 Wix 控制台開啟 **SEO & GEO**，向下捲動到 **Tools and settings**，選擇 **Site Verification**，開啟 **Google Search Console**，貼上標籤，然後按 **Save**。回到 Search Console，按 **Verify**。

### WordPress

- **快捷方法**：安裝免費的 **Site Kit by Google** 外掛程式（依次選「Plugins」（外掛程式）、「Add New」，然後搜尋 Site Kit）。開啟 Site Kit，按 **Sign in with Google**，然後跟着步驟做。它會替你證明網站屬於你，並把網站加入 Search Console。
- **手動方法**：在 Google 為 URL prefix 資源顯示的驗證畫面上，開啟 **HTML tag** 並複製標籤。大部分 SEO 外掛程式（包括 Yoast SEO 和 Rank Math）的設定裏，都有一個欄位用來填寫 Google 驗證碼。把標籤貼到那裏並儲存，然後在 Search Console 按 **Verify**。

### 其他網站

如果你可以編輯首頁的程式碼，就新增一個 URL prefix 資源，然後開啟「HTML tag」：把標籤貼到首頁的 head 部分裏面，發佈網站，再按「Verify」。

如果不可以，就選 Domain 資源。Google 會給你一小段文字，稱為 TXT 記錄。登入你購買網域的公司，把這項記錄加入網域的 DNS 設定，然後按「Verify」。Google 表示，新記錄最長可能要兩三天才看得到，所以如果驗證失敗，第二天再試一次。

::callout{type="warning"}
驗證成功之後，請把標籤或記錄留在原處。Google 會不時再檢查，一旦找不到，你就會失去存取權。
::

## 第 3 步：提交 Sitemap

Sitemap（網站地圖）是一個列出你網站所有網頁的檔案。提交 Sitemap，意思是告訴 Google 這個檔案在哪裏。你不用上載任何東西。

### 找出你的 Sitemap 網址

| 你的網站是用甚麼建立的 | Sitemap 通常位於 |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress（沒有 SEO 外掛程式） | `/wp-sitemap.xml` |
| WordPress（使用 Yoast SEO 或 Rank Math） | `/sitemap_index.xml` |
| 其他 | 先試試 `/sitemap.xml` |

把這段結尾加到你的網址後面，然後在瀏覽器開啟，例如 `https://www.example.com/sitemap.xml`。如果看到一列連結，那就是你的 Sitemap。

還是不確定？用我們免費的 [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)檢查你的網站。如果你的網站有列明 Sitemap，結果會在「列出嘅 Sitemap」下面顯示它的網址。

### 提交 Sitemap

::process-steps
---
items:
  - title: "開啟「Sitemaps」"
    body: "在 Search Console 左邊的選單，選擇「Indexing」（索引）下面的「Sitemaps」。"
  - title: "輸入 Sitemap 網址"
    body: "在「Add a new sitemap」（新增 Sitemap）欄位，輸入你找到的結尾，例如 sitemap.xml。網址的開頭，Google 已經替你填好。"
  - title: "按「Submit」（提交）"
    body: "Sitemap 會出現在下面的清單。Google 讀取之後，狀態會變成「Success」（成功），可能需要幾天。"
---
::

這件事只需做一次。當你新增網頁、產品或網誌文章時，Shopify、Wix 和 WordPress 都會自動更新 Sitemap。

## 第 4 步：要求 Google 為重要的網頁建立索引

Sitemap 告訴 Google 你的網站有甚麼。「URL Inspection」（網址審查）工具則讓你檢查某一個網頁，並要求 Google 盡快到訪。只需用在首頁和幾個最重要的網頁上，不用每個網頁都做。

::process-steps
---
items:
  - title: "貼上網頁的網址"
    body: "把網頁的完整網址貼到 Search Console 頂部的搜尋列，然後按 Enter。"
  - title: "查看結果"
    body: "Google 會回覆「URL is on Google」（網址在 Google 服務中），或者「URL is not on Google」（網址不在 Google 服務中）並說明原因。"
  - title: "按「Request indexing」（要求建立索引）"
    body: "Google 會把網頁加入等候名單。Google 表示，建立索引可能需要一至兩個星期，而且提出要求並不保證網頁一定會出現。"
---
::

每次發佈重要的新網頁，或者大幅修改某個網頁之後，都再做一次。

## 第 5 步：把 Search Console 連接到 PostingExpress.ai

現在，控制台終於有數據可以讀取了。

1. 在 PostingExpress.ai 控制台的設定步驟中按 **連接 Search Console**，或者在「整合服務」頁面按 **連接**。
2. 選擇你在第 1 步使用的同一個 Google 帳戶。
3. 在 Google 的授權畫面上，保持剔選 Search Console 的方格，然後按 **Continue**（繼續）。

我們只會讀取你的數字，絕不會更改你 Search Console 裏的任何東西。如果想了解我們收集了你的哪些資料，請[按這裡](/privacy)。

**資源在另一個 Google 帳戶裏**？用擁有該資源的帳戶開啟 Search Console，前往 **Settings**（設定），再選 **Users and permissions**（用戶和權限），按 **Add user**（新增用戶），然後輸入你用來連接 PostingExpress.ai 的 Google 帳戶電郵地址。選「Restricted」（受限制）權限就足夠，因為我們只會讀取。

## 之後會看到甚麼

| 時間 | 你會看到甚麼 |
|---|---|
| 當天 | 資源已經建立並通過驗證。報告仍然是空白的。 |
| 幾天之後 | Search Console 的 Performance（成效）報告開始出現第一批點擊次數和曝光次數。 |
| 之後每一天 | Search Console 的數字通常會遲大約 2 天，所以今天的到訪要到後天才會顯示。 |
| 在 PostingExpress.ai | 你的「首頁」和「流量及對手」頁面會顯示過去 28 日的數字：點擊次數、曝光次數、熱門搜尋和熱門網頁。 |

## 如果出了問題

| 問題 | 可能的原因 | 解決方法 |
|---|---|---|
| 驗證失敗 | 標籤還未出現在已發佈的首頁上，或者網站要輸入密碼才看得到 | 發佈網站，等 15 分鐘，再按一次「Verify」 |
| Sitemap 顯示「Couldn't fetch」（無法擷取） | 網址有錯，或者網站封鎖了 Google | 在瀏覽器開啟 Sitemap 網址。如果開得到，就等幾天：Google 會自動再試 |
| 「Sitemaps」頁面不讓你提交 | 你只是資源的用戶，不是擁有人 | 請擁有人代為提交，或者請對方把你設為擁有人 |
| PostingExpress.ai 說你的網站不在 Search Console 裏 | 你連接的 Google 帳戶，不是擁有該資源的那一個 | 用正確的帳戶重新連接，或者在「Users and permissions」加入你的帳戶 |
| 全部設定好了，但數字是零 | 網站還很新，或者 Google 還未在任何搜尋中顯示它 | 多等幾個星期，並繼續發佈有用的網頁 |

## 你的設定清單

::checklist
---
title: "Google Search Console 設定完成"
items:
  - "我的網站已加為資源，並顯示為已驗證。"
  - "驗證用的標籤或記錄仍然留在原處。"
  - "我的 Sitemap 已經提交，狀態是「Success」。"
  - "我已要求 Google 為首頁和最重要的網頁建立索引。"
  - "Search Console 已用同一個 Google 帳戶連接到 PostingExpress.ai。"
---
::

## 下一步

Search Console 顯示的是來自 Google 的到訪。想看到每一次到訪，包括 AI 助手帶來的訪客，就要一併[設定 Google Analytics 4](/learn/google-analytics-4-setup)。想明白這些數字代表甚麼，請閱讀[甚麼是 SEO？](/learn/what-is-seo)。
