---
title: "Google Search Console 設定指南：逐步操作說明"
description: "把您的網站加入 Google Search Console、驗證擁有權、提交 Sitemap（網站地圖），並請 Google 為您的網頁建立索引，Shopify、Wix 或 WordPress 都適用。"
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Google Search Console 是 Google 的免費工具，可查看哪些搜尋字詞為網站帶來訪客。設定大約需要 15 分鐘。"
  - "一共 4 個步驟：加入您的網站、驗證網站擁有權、提交 Sitemap（網站地圖），再請 Google 為您最重要的網頁建立索引。"
  - "Shopify 和 Wix 的 Sitemap 位於 /sitemap.xml。WordPress 的位於 /wp-sitemap.xml；如果是由 SEO 外掛產生的，則位於 /sitemap_index.xml。"
  - "請先完成這些設定，再將 Search Console 連結至 PostingExpress.ai，並且用同一個 Google 帳號登入，這樣我們才能讀到您在 Google 的真實數字。"
faq:
  - q: "Google Search Console 是免費的嗎？"
    a: "是的。任何網站都可以免費使用，您只需要一個 Google 帳號。"
  - q: "我的網站一定要有 Search Console 才會出現在 Google 上嗎？"
    a: "不用。就算沒有它，Google 也找得到網站。有了 Search Console，您可以看到 Google 找到了什麼、告訴 Google 您的 Sitemap 在哪裡，還能請它早一點為某個網頁建立索引。"
  - q: "要多久才看得到數字？"
    a: "Google 表示，加入網站後過幾天，資料就會開始出現。訪客不多的新網站，一開始能看到的可能很少。"
  - q: "我該選「網域」資源，還是「網址前置字元」資源？"
    a: "兩種都能搭配 PostingExpress.ai 使用。在 Shopify、Wix 和 WordPress 上，「網址前置字元」資源比較容易驗證。「網域」資源會涵蓋您網址的所有版本，但您得到購買網域的那家公司新增一筆記錄。"
  - q: "我的 Sitemap 在哪裡？"
    a: "如果是 Shopify 或 Wix，在您的網站網址後面加上 /sitemap.xml。如果是 WordPress，試試 /wp-sitemap.xml；如果您有用 Yoast SEO 或 Rank Math，就試試 /sitemap_index.xml。"
  - q: "PostingExpress.ai 會拿我的 Search Console 做什麼？"
    a: "系統僅讀取以下統計數據：點擊數、您被顯示的次數，以及帶來這些數字的搜尋字詞和網頁。系統不會修改 Search Console 中的任何資料或設定。"
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "貼上網站連結，即可免費查看 Google 目前能讀取的網站內容。"
  button: "免費檢查我的網站"
translatedFrom: "3d81ed17df11b69b"
---

**Google Search Console** 是 Google 提供給網站擁有者的免費工具。您可查看哪些搜尋字詞為網站帶來訪客、網頁在 Google 的曝光次數，以及 Google 讀取哪些網頁時遇到問題。本指南以 4 個步驟說明初始設定流程，再介紹如何將服務連結至 PostingExpress.ai。

若主控台顯示「已經設定好 Google Search Console 了嗎？」，請按照本指南完成設定，並在最後一步返回主控台按下「連結」。

## 事前準備

| 您需要 | 原因 |
|---|---|
| 一個 Google 帳號 | Search Console 是掛在 Google 帳號底下的。免費的 Gmail 帳號就夠了。 |
| 一個已發布的網站 | 如果網站還藏在密碼或「即將上線」頁面後面，Google 就無法驗證。 |
| 能登入網站後台 | 用來貼上 Google 給您的一小行程式碼，或是安裝外掛。 |
| 完整且正確的網站網址 | 須包含 `https://`，是否使用 `www` 也須與瀏覽器網址列顯示的內容一致。 |

::callout{type="tip"}
請使用您的商家會長期保留的 Google 帳號。如果是設計師或代理商用他們自己的帳號幫您設定，記得請他們事後把您加為擁有者。
::

## 步驟 1：將網站新增為資源

Search Console 把每個網站稱為一個「資源」。

::process-steps
---
items:
  - title: "開啟 Search Console"
    body: "前往 search.google.com/search-console，用您的 Google 帳號登入。"
  - title: "按下「新增資源」"
    body: "它在左上角的資源清單裡。第一次登入時，Google 會直接顯示這份表單。"
  - title: "選擇資源類型"
    body: "Google 提供兩種：「網域」和「網址前置字元」。下面的表格可以幫您決定。"
  - title: "輸入您的網站網址"
    body: "如果選「網址前置字元」，請輸入包含 https:// 的完整網址。如果選「網域」，僅需輸入網域名稱，例如 example.com。"
  - title: "按下「繼續」"
    body: "接著 Google 會列出幾種方法，讓您驗證網站擁有權。這就是步驟 2。"
---
::

| | 網址前置字元 | 網域 |
|---|---|---|
| **您要輸入的內容** | `https://www.example.com` | `example.com` |
| **涵蓋範圍** | 只有開頭完全相同的網址 | 涵蓋所有版本，無論是否含有 `www`，或使用 `http` 還是 `https` |
| **驗證方式** | 有好幾種，包括在網站裡加一行程式碼 | 只能到購買網域的那家公司新增一筆記錄 |
| **最適合** | 想快速完成的 Shopify、Wix 和 WordPress 網站擁有者 | 能更改網域設定的網站擁有者 |

兩種類型都能搭配 PostingExpress.ai 使用。如果您拿不定主意，就選「網址前置字元」，然後打開您的網站首頁，把瀏覽器顯示的網址一字不差地輸入進去。

## 步驟 2：驗證網站擁有權

Google 會先驗證網站擁有權，再開放相關數據供您查閱。驗證方法取決於建立網站所用的平台。

### Shopify

您的商店必須先對外開放：如果訪客還要輸入密碼才能進入，Google 就無法驗證這家商店。

::process-steps
---
items:
  - title: "複製 HTML 標記"
    body: "在 Google 為「網址前置字元」資源顯示的驗證畫面上，展開「HTML 標記」，再按下「複製」。這個頁面先不要關。"
  - title: "開啟佈景主題的程式碼"
    body: "在 Shopify 後台前往「網路商店」。在您的佈景主題旁邊打開選單，選擇「編輯程式碼」。"
  - title: "貼上標記"
    body: "在 Layout 資料夾裡開啟 theme.liquid。把標記貼在開頭的 head 標籤正下方的空白行，再按下「儲存」。"
  - title: "按下「驗證」"
    body: "回到 Search Console，按下「驗證」。如果 Google 顯示錯誤，等 15 分鐘後再按一次「驗證」。"
---
::

### Wix

Wix 網站要先升級到 Premium 方案，並連結您自己的網域，才能通過 Google 驗證。

- **快速做法**：在您的 Wix 主控台開啟 SEO Setup Checklist（SEO 設定清單），完成它的第一個步驟，再按下 **Connect to Google**。Wix 會幫您把網站加入 Search Console，並替您提交 Sitemap，所以您可以跳過步驟 3。
- **手動設定**：在 Google 為「網址前置字元」資源顯示的驗證畫面上，展開 **HTML 標記**並複製標記。在您的 Wix 主控台開啟 **SEO & GEO**，往下捲到 **Tools and settings**（工具與設定），選擇 **Site Verification**（網站驗證），開啟 **Google Search Console**，貼上標記，再按下**儲存**。回到 Search Console，按下**驗證**。

### WordPress

- **快速做法**：安裝免費的 **Site Kit by Google** 外掛（依序點選「外掛」、「安裝外掛」，再搜尋 Site Kit）。開啟 Site Kit，按下 **Sign in with Google**（使用 Google 帳號登入），再照著步驟做。它會驗證網站擁有權，並幫您把網站加入 Search Console。
- **手動設定**：在 Google 為「網址前置字元」資源顯示的驗證畫面上，展開 **HTML 標記**並複製標記。大部分的 SEO 外掛，包括 Yoast SEO 和 Rank Math，都在設定裡留了一個欄位讓您填入 Google 驗證碼。把標記貼進去並儲存，再到 Search Console 按下**驗證**。

### 其他任何網站

如果您能編輯首頁的程式碼，就新增一個「網址前置字元」資源，並展開「HTML 標記」：把標記貼到首頁的 head 區段裡，發布之後按下「驗證」。

若無法完成上述操作，請選擇「網域」資源。Google 會給您一小段文字，叫做 TXT 記錄。登入您購買網域的那家公司，把這筆記錄加到網域的 DNS 設定裡，再按下「驗證」。Google 表示，新的記錄最多可能要 2 到 3 天才讀得到，所以如果驗證失敗，隔天再試一次。

::callout{type="warning"}
驗證通過後，標記或記錄都要留在原處。Google 會不定期重新檢查，一旦它不見了，您就會失去存取權。
::

## 步驟 3：提交您的 Sitemap

Sitemap（網站地圖）是一個列出您的網站上各個網頁的檔案。提交 Sitemap 時只需向 Google 提供檔案位置，無須上傳檔案。

### 找出您的 Sitemap 網址

| 您的網站是用什麼架設的 | Sitemap 通常位於 |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress，沒有 SEO 外掛 | `/wp-sitemap.xml` |
| WordPress，有 Yoast SEO 或 Rank Math | `/sitemap_index.xml` |
| 其他 | 先試試 `/sitemap.xml` |

把這個結尾加到您的網站網址後面，再用瀏覽器打開，例如 `https://www.example.com/sitemap.xml`。如果您看到一長串連結，那就是您的 Sitemap。

如仍有疑問，可使用免費的 [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)檢查網站。若網站已宣告 Sitemap，結果中的「列出的 Sitemap」欄位便會顯示其網址。

### 提交 Sitemap

::process-steps
---
items:
  - title: "開啟「Sitemap」"
    body: "在 Search Console 左側選單的「建立索引」底下，選擇「Sitemap」。"
  - title: "輸入 Sitemap 網址"
    body: "在「新增 Sitemap」欄位裡，輸入您找到的結尾，例如 sitemap.xml。網址的前半段 Google 會幫您填好。"
  - title: "按下「提交」"
    body: "Sitemap 會出現在下方的清單裡。等 Google 讀取完畢，狀態就會變成「成功」，這可能需要幾天。"
---
::

這項設定只需完成一次。日後新增網頁、商品或部落格文章時，Shopify、Wix 和 WordPress 都會自動更新 Sitemap。

## 步驟 4：請 Google 為您的重要網頁建立索引

Sitemap 會向 Google 列出網站上的網頁。「網址審查」工具則可用於檢查單一網頁，並要求 Google 儘快爬取該頁。建議優先檢查首頁和幾個重要網頁，無須逐頁操作。

::process-steps
---
items:
  - title: "貼上網頁網址"
    body: "把網頁的完整網址貼到 Search Console 最上方的搜尋列，再按下 Enter 鍵。"
  - title: "查看結果"
    body: "Google 會回覆「網址已在 Google 服務中」，或是「網址不在 Google 服務中」並附上原因。"
  - title: "按下「要求建立索引」"
    body: "Google 會把這個網頁排入等候清單。Google 表示，建立索引最多可能需要一到兩週，而且提出要求並不保證網頁一定會出現。"
---
::

之後每當您發布重要的新網頁，或是大幅修改某個網頁，都再做一次同樣的步驟。

## 步驟 5：將 Search Console 連結至 PostingExpress.ai

現在，主控台有資料可以讀了。

1. 在您的 PostingExpress.ai 主控台，按下設定步驟裡的**連結 Search Console**，或是「整合服務」頁面上的**連結**。
2. 選擇您在步驟 1 使用的同一個 Google 帳號。
3. 在 Google 的權限畫面上，保持勾選 Search Console 的選項，再按下**繼續**。

我們僅讀取統計數據，不會修改 Search Console 中的任何資料或設定。如果想了解我們收集了您的哪些資訊，請[點這裡](/privacy)。

**資源在另一個 Google 帳號裡嗎**？用擁有該資源的帳號開啟 Search Console，前往**設定**，再到**使用者和權限**，按下**新增使用者**，輸入您用來連結 PostingExpress.ai 的那個 Google 帳號的電子郵件地址。選「受限制」權限就夠了，因為我們只會讀取。

## 設定完成後會看到什麼

| 時間 | 您會看到什麼 |
|---|---|
| 當天 | 資源已建立並通過驗證。報表還是空的。 |
| 幾天後 | 第一批點擊數和曝光次數會出現在 Search Console 的「成效」報表裡。 |
| 之後的每一天 | Search Console 的數字通常會晚 2 天左右，所以今天的造訪要到後天才看得到。 |
| 在 PostingExpress.ai | 您的「首頁」和「流量與競爭對手」頁面會顯示最近 28 天的資料：點擊數、曝光次數、熱門搜尋字詞和熱門頁面。 |

## 疑難排解

| 問題 | 可能的原因 | 建議做法 |
|---|---|---|
| 驗證失敗 | 標記還沒出現在已上線的首頁上，或是網站還藏在密碼後面 | 發布網站，等 15 分鐘，再按一次「驗證」 |
| Sitemap 顯示「無法擷取」 | 網址錯了，或是網站擋住了 Google | 用瀏覽器打開 Sitemap 網址。如果打得開，就等幾天：Google 會自己再試一次 |
| 「Sitemap」頁面不讓您提交 | 您是這個資源的使用者，不是擁有者 | 請擁有者幫您提交，或是把您設為擁有者 |
| PostingExpress.ai 說您的網站不在 Search Console 裡 | 您連結的 Google 帳號，和擁有該資源的帳號不是同一個 | 用正確的帳號重新連結，或是到「使用者和權限」新增您的帳號 |
| 全都設定好了，數字卻是零 | 網站還很新，或是 Google 還沒在任何搜尋中顯示它 | 給它幾個星期，並持續發布有幫助的網頁 |

## 設定檢查清單

::checklist
---
title: "Google Search Console 設定完成"
items:
  - "我的網站已新增為資源，並顯示為已驗證。"
  - "驗證用的標記或記錄還留在原處。"
  - "我的 Sitemap 已提交，狀態是「成功」。"
  - "我已請 Google 為我的首頁和最重要的網頁建立索引。"
  - "Search Console 已用同一個 Google 帳號連結到 PostingExpress.ai。"
---
::

## 下一步

Search Console 顯示的是來自 Google 的造訪。如果想看到每一次造訪，包括 AI 助理帶來的，請一併[設定 Google Analytics 4](/learn/google-analytics-4-setup)。如果想了解這些數字代表什麼，請閱讀 [SEO 是什麼？](/learn/what-is-seo)。還沒使用 PostingExpress.ai？[免費網站檢查](/free-check)會顯示 Google 和 AI 助理目前如何看待您的網站。
