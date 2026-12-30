---
title: "llms.txt 說明：它能做什麼，不能做什麼"
description: "了解 llms.txt 的用途、撰寫方式和讀取對象，以及為何它適合作為 GEO 的輔助措施，而非主要策略。"
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "llms.txt 是一項還在提案階段的慣例：一個放在 yourdomain.com/llms.txt 的 Markdown 檔案，為 AI 工具摘要您的網站，並連結到您最好的網頁。"
  - "就我們所知，主要的 AI 業者都沒有證實在回答問題時會用到它，Google 也說過它的搜尋不會使用這個檔案。"
  - "加上它的成本很低，對確實會讀取它的 AI 代理和開發者工具可能有幫助，所以算是一個合理的小加分項，但它不是提升排名或推薦的施力點。"
  - "清楚的網頁、結構化資料，以及讓爬蟲進得來，都遠比它重要。"
faq:
  - q: "ChatGPT、Gemini 或 Claude 會使用 llms.txt 嗎？"
    a: "就我們所知，主要業者都沒有證實會讀取 llms.txt 來決定回答內容，Google 也說過它的搜尋不會使用這個檔案。有些工具、程式設計助理和 AI 代理確實會讀取它。最新狀況請查看各業者的官方文件。"
  - q: "llms.txt 和 robots.txt 一樣嗎？"
    a: "兩者不同。robots.txt 指定爬蟲可擷取及不可擷取的內容。llms.txt 則是供人和機器閱讀的摘要，提供重要網頁的連結，不負責控制存取權限。"
  - q: "我該加上它嗎？"
    a: "建立檔案只需幾分鐘，通常也沒有負面影響，可在時間許可時加入。但應先完成基本工作：確保網頁可供爬取、清楚列明事實、加入 schema 標記，以及允許 AI 爬蟲存取。"
  - q: "llms-full.txt 是什麼？"
    a: "一個選用的、篇幅較長的搭配檔案，把重要網頁的全文集中在一處，提供給偏好一次讀取所有內容的工具使用。"
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "用免費產生器，兩分鐘就能建立一份乾淨的 llms.txt，接著再檢查您的整個網站。"
  button: "開啟 llms.txt 產生器"
  to: "/tools/llms-txt-generator"
translatedFrom: "c35a4bc0570ab969"
---

**llms.txt** 是一項提案，由 Jeremy Howard 在 2024 年 9 月發表，詳細說明在 llmstxt.org，內容是在網站根目錄放一個簡單的 Markdown 檔案。它提供 AI 工具一份簡短、乾淨的摘要，說明您是誰，並連結到最重要的網頁，沒有選單、程式腳本和廣告的干擾。

## 檔案格式範例

```markdown
# Blue Door Cafe

> Specialty coffee and brunch in Mong Kok, Hong Kong. Open daily 8am to 6pm.
> Dine-in, takeaway and same-day delivery within Kowloon.

## Menu and prices
- [Drinks](https://bluedoor.example/drinks): espresso, filter and seasonal drinks
- [Brunch](https://bluedoor.example/brunch): all-day brunch menu

## Visit us
- [Location and hours](https://bluedoor.example/visit): address, map, opening hours
- [Delivery](https://bluedoor.example/delivery): areas, fees and cut-off times
```

結構分成四個部分：一個標題、一段放在引言區塊中的摘要、選填的詳細說明，接著是幾個區段的連結，每個連結附上簡短說明。

## llms.txt 的實際效益

| 問題 | 目前已知的情況 |
|---|---|
| 它是官方標準嗎？ | 不是。它是社群提出的提案。 |
| 主要的 AI 業者有說會讀取它來決定回答內容嗎？ | 就我們所知沒有。請查看他們的文件，留意最新消息。 |
| Google 的搜尋會使用它嗎？ | Google 說過不會。 |
| 有誰在使用它嗎？ | 有些開發者工具、程式設計助理和 AI 代理框架會擷取它，以便取得格式乾淨的說明文件。 |
| 會有壞處嗎？ | 只要內容正確、和您的網站相符，可能性非常低。 |
| 是否值得投入時間？ | 值得，但應先完成基本設定。 |

::callout{type="warning" title="避免誇大 llms.txt 的效益"}
如果有人把 llms.txt 當成在 ChatGPT 取得排名的方法來推銷，請提高警覺。AI 助理是根據搜尋和品質訊號來選擇來源，詳情請見 [AI 助理如何選擇推薦對象](/learn/how-ai-assistants-choose-who-to-recommend)。
::

## llms.txt、robots.txt、sitemap.xml 與 schema 的比較

| 檔案或標記 | 用途 | 對象 | 效果 |
|---|---|---|---|
| `robots.txt` | 允許或封鎖爬取 | 所有爬蟲 | 由會遵守的爬蟲自行落實 |
| `sitemap.xml` | 列出您希望被爬取的網址 | 搜尋引擎 | 幫助搜尋引擎發現網頁 |
| `llms.txt` | 摘要您的網站，並指向重要網頁 | 會讀取它的 AI 工具 | 選用，大多數業者尚未證實採用 |
| Schema（JSON-LD） | 以結構化的形式描述網頁上的事實 | 搜尋引擎和 AI 系統 | 幫助機器正確讀取事實 |

請參考 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt) 和 [schema 標記教學](/learn/schema-markup-guide)。

## 如何寫好這個檔案

::checklist
---
title: "llms.txt 檢查清單"
items:
  - "用商家或網站名稱當作唯一的 # 標題。"
  - "摘要要寫成平實的事實：您做什麼、在哪裡、服務誰。不要放標語。"
  - "只列出您最有用的網頁，不要每一頁都列。"
  - "為每個連結附上簡短說明，交代裡面有什麼。"
  - "使用完整的網址，並確認每個連結都能正常開啟。"
  - "保持內容正確，價格、營業時間或服務有變動時就更新。"
  - "放在根目錄，讓它可以從 yourdomain.com/llms.txt 開啟。"
---
::

使用[免費的 llms.txt 產生器](/tools/llms-txt-generator)，不用親手寫 Markdown 也能建立一份。

## 在常見平台上要放在哪裡

| 平台 | 常見做法 |
|---|---|
| WordPress | 使用能在根目錄提供純文字檔的外掛，或透過主機商的檔案管理員上傳 |
| Shopify | Shopify 不支援在根目錄放置任意檔案，所以要用網址重新導向，導向一個託管在別處的檔案，或使用支援這項功能的應用程式 |
| Wix | 用網址重新導向，導向一個託管在別處的檔案；如果您的方案有提供，也可以使用 Wix 的自訂檔案選項 |
| 自架網站 | 把 `llms.txt` 放在網站根目錄 |

平台的功能會變動，所以請查看您所用平台目前提供的選項。

## llms.txt 與 llms-full.txt 比較

| | llms.txt | llms-full.txt |
|---|---|---|
| **內容** | 一段簡短摘要和一份精選的連結清單 | 把重要網頁的全文放在同一個檔案裡 |
| **大小** | 小，大約一到兩個螢幕的長度 | 可能很大 |
| **最適合** | 所有想要一個乾淨入口的網站 | 說明文件、說明中心和參考資料網站 |
| **風險** | 低 | 內容重複；必須和網站保持同步 |
| **對小型企業的結論** | 做好基本功之後值得加 | 通常不需要 |

## 您該加嗎？快速決策表

| 您的情況 | 要加 llms.txt 嗎？ | 原因 |
|---|---|---|
| AI 爬蟲被封鎖了，而您還沒發現 | **還不要**。先修正存取問題 | 沒人讀得到的檔案毫無作用 |
| 網頁上的事實太單薄或不一致 | **還不要**。先修正網頁 | llms.txt 只能指向已經存在的內容 |
| 基本功紮實的在地商家或小型企業 | **要，當作低成本的加分項** | 十分鐘就能完成，幾乎沒有壞處 |
| 說明文件、開發者或軟體網站 | **要** | 目前已知的主要讀者就是開發者工具 |
| 有數千個網頁的大型網站 | **要，但要精選** | 凸顯最重要的 10 到 30 個網頁 |

## llms.txt 常見錯誤

這是我們編輯團隊的排名，列出會讓這個檔案失去作用或造成誤導的錯誤。

::ranking-table
---
title: "llms.txt 的錯誤（編輯評估）"
scoreLabel: "損害程度"
headers: ["為什麼重要", "容易修正嗎？"]
rows:
  - name: "連結指向被封鎖、失效或被重新導向的網頁"
    score: 90
    cells: ["把工具帶進死路", "是"]
  - name: "事實和您的網站不一致"
    score: 86
    cells: ["造成互相矛盾的來源", "是"]
  - name: "列出每一個網頁，而不是只列重要的"
    score: 70
    cells: ["重點被淹沒", "是"]
  - name: "寫行銷標語，而不是平實的事實"
    score: 64
    cells: ["沒有值得引述的內容", "是"]
  - name: "從來不更新"
    score: 62
    cells: ["舊的價格和營業時間一直留在網路上", "需要設提醒"]
  - name: "放在子資料夾，而不是根目錄"
    score: 55
    cells: ["工具不會去那裡找", "是"]
---
::

## 測試您的檔案

::process-steps
---
title: "三步驟測試"
items:
  - title: "在瀏覽器中開啟"
    body: "開啟 yourdomain.com/llms.txt。您應該看到純文字，而不是網頁或錯誤訊息。"
  - title: "點擊每一個連結"
    body: "每個連結都應該開啟正確的網頁，並得到正常的回應，而不是一連串的重新導向或登入畫面。"
  - title: "和您的網站比對"
    body: "確認價格、營業時間和地址都和線上的網頁一致，並用檢查工具確認找得到這個檔案。"
---
::

## 優先順序：加上 llms.txt 之前該做的事

1. 確認 AI 搜尋爬蟲連得到您的網頁（[教學](/learn/ai-crawlers-robots-txt)）。
2. 把重要事實用清楚的文字寫在網頁上。
3. 加上 [schema 標記](/learn/schema-markup-guide)。
4. 在其他可信網站上獲得說法一致的提及。
5. 然後再加上 llms.txt。

## 下一步

用[免費產生器](/tools/llms-txt-generator)建立檔案並上傳，再用 [AI 爬蟲檢查工具](/tools/robots-checker)確認它能開啟；工具也會顯示是否找到 llms.txt。llms.txt 只是其中一小塊：[免費網站檢查](/free-check)會顯示 Google 和 AI 助理在您的網站上找到的一切。
