---
title: "llms.txt 解說：它能做甚麼，不能做甚麼"
description: "llms.txt 是甚麼、怎樣寫、實際上誰會讀它，以及為甚麼它只應該是一項小小的加分，而不是你主要的 GEO 策略。"
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "llms.txt 是一項建議中的慣例：一個放在 yourdomain.com/llms.txt 的 Markdown 檔案，為 AI 工具概括你的網站，並連結到你最好的網頁。"
  - "據我們所知，主要的 AI 供應商都沒有證實回答問題時會使用它，而 Google 已表明搜尋不會使用它。"
  - "加入它的成本很低，對確實會讀取它的 AI 代理和開發者工具可能有幫助，所以是一項合理的小加分，但它不是提升排名或推薦的手段。"
  - "清晰的網頁、結構化資料和容許爬蟲讀取，重要得多。"
faq:
  - q: "ChatGPT、Gemini 或 Claude 會使用 llms.txt 嗎？"
    a: "我們未見主要供應商證實會讀取 llms.txt 來挑選答案，而 Google 已表明搜尋不會使用它。部分工具、編程助手和 AI 代理確實會讀取。最新情況請查看供應商的說明文件。"
  - q: "llms.txt 和 robots.txt 是同一樣東西嗎？"
    a: "不是。robots.txt 告訴爬蟲甚麼可以擷取、甚麼不可以。llms.txt 則是一份人和機器都讀得懂的摘要，指向你最有用的網頁。它不會封鎖或允許任何東西。"
  - q: "我應該加入它嗎？"
    a: "只需幾分鐘，也沒有壞處，所以有時間的話可以加，但要先做好基本功：可被爬取的網頁、清晰的事實、schema 標記，以及容許 AI 爬蟲讀取。"
  - q: "llms-full.txt 是甚麼？"
    a: "一個可選擇加入、篇幅較長的配套檔案，把重要網頁的全文集中放在一處，方便那些偏好一次過讀取所有內容的工具。"
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "用免費產生器，兩分鐘就能建立一個簡潔的 llms.txt，然後再檢查你的整個網站。"
  button: "開啟 llms.txt 產生器"
  to: "/tools/llms-txt-generator"
translatedFrom: "4e162aa81d177955"
---

**llms.txt** 是 Jeremy Howard 在 2024 年 9 月發表的一項建議，詳情載於 llmstxt.org：在網站的根目錄放一個簡單的 Markdown 檔案。它為 AI 工具提供一份簡短、乾淨的摘要，說明你是誰，並連結到最重要的網頁，沒有選單、指令碼和廣告的干擾。

## 檔案的樣子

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

結構分為四部分：一個標題、一段放在引用區塊中的摘要、可選擇加入的詳細資料，然後是多個連結部分，每條連結附簡短說明。

## 它有幫助嗎？坦白的評估

| 問題 | 目前所知 |
|---|---|
| 它是官方標準嗎？ | 不是。它是社群提出的建議。 |
| 主要 AI 供應商有沒有說會讀取它來挑選答案？ | 據我們所知沒有。請查看它們的說明文件，留意更新。 |
| Google 搜尋會使用它嗎？ | Google 已表明不會。 |
| 有人使用它嗎？ | 部分開發者工具、編程助手和 AI 代理框架會擷取它，以取得格式乾淨的說明文件。 |
| 它會有壞處嗎？ | 只要內容準確，並與你的網站一致，機會極低。 |
| 值得花工夫嗎？ | 算是值得，但要先做好基本功。 |

::callout{type="warning" title="不要誇大它的作用"}
如果有人把 llms.txt 說成是在 ChatGPT 取得排名的方法來推銷，就要提防。助手是根據搜尋和質素訊號來挑選來源的，詳見 [AI 助手如何決定推薦誰](/learn/how-ai-assistants-choose-who-to-recommend)。
::

## llms.txt、robots.txt、sitemap.xml 與 schema 的比較

| 檔案或標記 | 用途 | 對象 | 效果 |
|---|---|---|---|
| `robots.txt` | 允許或封鎖爬取 | 所有爬蟲 | 由遵守它的爬蟲執行 |
| `sitemap.xml` | 列出你希望被爬取的網址 | 搜尋引擎 | 有助搜尋引擎發現網頁 |
| `llms.txt` | 概括你的網站，並指向重要網頁 | 會讀取它的 AI 工具 | 可選擇加入；大部分供應商未證實會使用 |
| Schema（JSON-LD） | 以結構化的形式描述網頁上的事實 | 搜尋引擎和 AI 系統 | 有助機器正確讀取事實 |

請參閱 [AI 爬蟲與 robots.txt](/learn/ai-crawlers-robots-txt) 和 [schema 標記教學](/learn/schema-markup-guide)。

## 怎樣寫好一個 llms.txt

::checklist
---
title: "llms.txt 清單"
items:
  - "用商戶或網站的名稱作為唯一的 # 標題。"
  - "摘要只寫平實的事實：你做甚麼、在哪裡、服務甚麼人。不要寫口號。"
  - "只列出最有用的網頁，不要每一頁都列。"
  - "為每條連結加上簡短說明，交代它的內容。"
  - "使用完整的網址，並確保每條連結都能打開。"
  - "保持內容準確，價錢、營業時間或服務有改動時就要更新。"
  - "放在根目錄，讓它可以在 yourdomain.com/llms.txt 打開。"
---
::

使用[免費的 llms.txt 產生器](/tools/llms-txt-generator)，不用親手寫 Markdown 也能建立一個。

## 在常見平台上放在哪裡

| 平台 | 一般做法 |
|---|---|
| WordPress | 使用可在根目錄提供純文字檔案的外掛程式，或透過主機商的檔案管理員上載 |
| Shopify | Shopify 不能在根目錄提供任意檔案，所以要用 URL 重新導向指向寄存在別處的檔案，或使用支援這項功能的應用程式 |
| Wix | 用 URL 重新導向指向寄存在別處的檔案；如果你的計劃有提供，也可使用 Wix 的自訂檔案選項 |
| 自建網站 | 把 `llms.txt` 放在網站的根目錄 |

平台的功能會改變，所以請查看你所用平台目前提供的選項。

## llms.txt 與 llms-full.txt 的比較

| | llms.txt | llms-full.txt |
|---|---|---|
| **內容** | 一段簡短摘要和一份精選的連結清單 | 把重要網頁的全文放在一個檔案中 |
| **大小** | 小，一兩個畫面的長度 | 可以很大 |
| **最適合** | 所有想有一個簡潔入口的網站 | 說明文件、支援中心和參考資料網站 |
| **風險** | 低 | 內容重複；必須與網站保持同步 |
| **對中小企的結論** | 做好基本功後值得加入 | 通常沒有需要 |

## 你應該加入嗎？快速決定表

| 你的情況 | 要加入 llms.txt 嗎？ | 原因 |
|---|---|---|
| AI 爬蟲被封鎖了，而你沒有察覺 | **暫時不要**。先解決讀取問題 | 沒人讀取得到的檔案毫無作用 |
| 網頁上的事實單薄或不一致 | **暫時不要**。先改好網頁 | llms.txt 只能指向已有的內容 |
| 基本功紮實的本地商戶或中小企 | **要，當作低成本的加分項目** | 十分鐘的工夫，幾乎沒有壞處 |
| 說明文件、開發者或軟件網站 | **要** | 開發者工具是目前已知的主要讀者 |
| 有數千個網頁的大型網站 | **要，但須精選** | 突出最重要的 10 至 30 個網頁 |

## llms.txt 常見的出錯地方

這是我們編輯團隊的排名，列出令檔案變得無用或產生誤導的錯誤。

::ranking-table
---
title: "llms.txt 的錯誤（編輯評估）"
scoreLabel: "損害程度"
headers: ["為甚麼重要", "容易修正嗎？"]
rows:
  - name: "連結指向被封鎖、失效或被重新導向的網頁"
    score: 90
    cells: ["把工具帶進死胡同", "容易"]
  - name: "事實與你的網站不一致"
    score: 86
    cells: ["造成互相矛盾的來源", "容易"]
  - name: "把每一頁都列出，而不是只列重要的"
    score: 70
    cells: ["淹沒了重要的內容", "容易"]
  - name: "寫宣傳口號，而不是平實的事實"
    score: 64
    cells: ["沒有值得引用的內容", "容易"]
  - name: "從不更新"
    score: 62
    cells: ["舊價錢和舊營業時間一直留在網上", "需要設定提醒"]
  - name: "放在子資料夾，而不是根目錄"
    score: 55
    cells: ["工具不會到那裡找", "容易"]
---
::

## 測試你的檔案

::process-steps
---
title: "三步測試"
items:
  - title: "在瀏覽器中打開"
    body: "前往 yourdomain.com/llms.txt 這個網址。你應該看到純文字，而不是一個網頁或錯誤訊息。"
  - title: "點擊每一條連結"
    body: "每條連結都應該打開正確的網頁，並得到正常的回應，而不是一連串重新導向或登入頁面。"
  - title: "與你的網站對照"
    body: "檢查價錢、營業時間和地址是否與現時的網頁相符，並用檢查工具確認找得到檔案。"
---
::

## 優先次序：加入 llms.txt 之前要做的事

1. 確保 AI 搜尋爬蟲可以到達你的網頁（[教學](/learn/ai-crawlers-robots-txt)）。
2. 把重要的事實用清晰的文字寫在網頁上。
3. 加入 [schema 標記](/learn/schema-markup-guide)。
4. 爭取其他可信網站一致地提及你。
5. 然後才加入 llms.txt。

## 下一步

用[免費產生器](/tools/llms-txt-generator)建立檔案並上載，然後用 [AI 爬蟲檢查工具](/tools/robots-checker)確認它可以打開；這個工具也會告訴你有沒有找到 llms.txt。
