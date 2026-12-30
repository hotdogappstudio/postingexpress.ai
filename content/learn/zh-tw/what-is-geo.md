---
title: "GEO 是什麼？生成式引擎最佳化入門指南"
description: "GEO（生成式引擎最佳化）就是讓 ChatGPT、Gemini、Perplexity 和 AI Overviews 推薦您的方法。了解它如何運作，以及該從哪裡開始。"
level: beginner
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["beginner:2", "ai:1"]
takeaways:
  - "GEO 是一套做法，讓 AI 助理容易找到、理解您的商家，並在回答中推薦您。"
  - "AI 助理會結合模型在訓練中學到的內容與即時的網路搜尋，所以在搜尋結果和可信來源中都看得到您，這一點很重要。"
  - "GEO 看重的是清楚的事實、直接的回答、結構化資料、讓 AI 爬蟲進得來，以及在其他可信網站上被提及。"
  - "衡量 GEO 成效時，可使用顧客常問的問題向 AI 助理提問，並追蹤回答是否提及商家。"
faq:
  - q: "GEO 是什麼的縮寫？"
    a: "GEO 是 Generative Engine Optimization 的縮寫，也就是生成式引擎最佳化：針對會撰寫回答的生成式 AI 系統進行最佳化，例如 ChatGPT、Gemini、Perplexity、Copilot 和 Claude。"
  - q: "GEO、AEO 和 LLMO 的含義是否相同？"
    a: "這些名稱彼此重疊，指的都是同一個目標：在 AI 的回答中被提及、被引用。做法大致相同，所以叫什麼名字，不如把事情做好來得重要。"
  - q: "可以付費讓 ChatGPT 推薦我嗎？"
    a: "沒有辦法在回答本身買到推薦。有些 AI 產品正在測試廣告，但自然的提及，靠的是成為一個切題、有充分佐證的來源。"
  - q: "GEO 對在地商家有用嗎？"
    a: "有用。像「附近最好的牙醫」或「香港哪裡可以訂到當天送達的花」這類問題，正是使用者向 AI 助理尋求推薦時的常見提問。一致的商家資料和評價是關鍵。"
related: ["seo-vs-geo", "how-ai-assistants-choose-who-to-recommend", "ai-crawlers-robots-txt", "geo-glossary"]
cta:
  text: "免費檢查 AI 能見度，了解 ChatGPT、Gemini 和 Perplexity 目前如何介紹您的商家。"
  button: "檢查我的 AI 能見度"
translatedFrom: "06e0be9d7c6aaa35"
---

**GEO**（生成式引擎最佳化）是一套做法，讓 AI 助理容易找到、理解並推薦您的商家。這些 AI 助理包括 ChatGPT、Google Gemini 和 AI Overviews、Perplexity、Microsoft Copilot、DeepSeek 和 Claude。

這些工具不再列出十條藍色連結，而是直接寫出一個回答。如果有人問「香港哪裡可以訂到當天送達的花？」，AI 助理會點名幾家店。GEO 就是讓您成為其中一家的方法。

## 為什麼 GEO 現在很重要

越來越多人會請 AI 推薦、比較，或列出「最佳推薦」清單。Google 自己也在許多搜尋結果上方放上 AI 撰寫的摘要。只要出現 AI 摘要，使用者點進網站的次數就會變少。

::stat-row
---
items:
  - value: "8% vs 15%"
    label: "有點擊一般搜尋結果的造訪比例：出現 AI 摘要時是 8%，沒有出現時是 15%。"
    source: "Pew Research Center，2025 年 7 月（美國成年人，2025 年 3 月）"
    url: "https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/"
  - value: "1%"
    label: "在出現 AI 摘要的造訪中，使用者點擊摘要內連結的比例。"
    source: "Pew Research Center，2025 年 7 月"
    url: "https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/"
  - value: "26% vs 16%"
    label: "使用者看完就結束這次瀏覽的搜尋頁面比例：有 AI 摘要時與沒有時的對比。"
    source: "Pew Research Center，2025 年 7 月"
    url: "https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/"
---
::

Google 對這項研究的方法提出過異議，而且它描述的只是美國一個月的瀏覽情況，所以請把它當成一個訊號，而不是預測。

因此，**在回答中被提及**的價值，正變得和在下方列表中取得排名一樣高。

## AI 助理如何產生回答

AI 助理最多會用到兩種知識來源，而兩者的比例會因產品和問題而不同。

| 來源 | 這是什麼 | 對您的意義 |
|---|---|---|
| **訓練資料** | 模型在發布前學習過的文字 | 改變得很慢。關於您品牌的事實如果夠有力、又被廣泛重複提到，會有幫助。 |
| **即時搜尋（檢索）** | AI 助理在回答時搜尋網路並閱讀網頁 | 比較快就能影響。您的網頁必須可爬取、方便引述。 |
| **提問者的指示與情境** | 使用者的問題、所在位置、歷史紀錄 | 您無法控制，但在地資訊正確會有幫助。 |

由於即時搜尋已是大多數現代 AI 助理的一部分，**做好 SEO 就是做好 GEO 的基礎**。搜尋引擎找不到的網頁，不太可能被引用。詳細內容請看 [AI 助理如何選擇推薦對象](/learn/how-ai-assistants-choose-who-to-recommend)。

## 主要 AI 助理一覽

| 助理 | 開發商 | 會引用來源嗎？ | 備註 |
|---|---|---|---|
| ChatGPT | OpenAI | 會，使用搜尋功能時 | 搜尋型回答使用 OpenAI 的搜尋爬蟲（OAI-SearchBot） |
| Gemini 和 AI Overviews | Google | AI Overviews 會連結到來源 | 建立在 Google 搜尋之上；Google-Extended 是另一項獨立的控制設定 |
| Perplexity | Perplexity | 會，預設就會 | 大多數回答都會顯示編號的來源連結 |
| Copilot | Microsoft | 會，經常引用 | 取用 Bing 的索引 |
| Claude | Anthropic | 啟用搜尋功能時會 | 瀏覽網路時使用自己的搜尋爬蟲 |
| DeepSeek | DeepSeek | 不一定 | 在中文使用者之間很普及 |

功能和行為經常改變。請實際測試您的顧客在用的 AI 助理。[SEO 與 GEO 範例報告](/results)顯示這類測試會得出什麼結果：AI 助理多常提到一個商家，以及它們轉而推薦了誰。

## 哪些做法有助於獲得推薦

::process-steps
---
title: "GEO 的六個施力點"
items:
  - title: "把事實寫清楚"
    body: "您賣什麼、在哪裡、價格、營業時間、服務對象。把這些用純文字寫在網站上，不要只放在圖片或 PDF 裡。"
  - title: "回答真實的問題"
    body: "針對顧客真正會問的問題，加上 FAQ 和簡短、直接的回答。AI 助理偏好可以直接引述的段落。"
  - title: "加上結構化資料"
    body: "schema 標記讓機器不用猜，就能取得您的事實。請參考 schema 標記教學。"
  - title: "讓對的爬蟲進來"
    body: "如果您的 robots.txt 或防火牆封鎖了 AI 搜尋爬蟲，您就不可能被引用。用免費的 AI 爬蟲檢查工具確認設定。"
  - title: "在其他地方爭取提及"
    body: "評價、商家目錄、在地媒體和「最佳推薦」清單，有助於 AI 助理確認商家真實存在，並獲得第三方認可。"
  - title: "讓所有資訊保持一致"
    body: "名稱、地址、電話和重要事實在每個地方都要完全相同。互相矛盾的資料可能使 AI 助理難以判斷，或提供錯誤的商家資訊。"
---
::

## 六個施力點的排名

六項都重要，但對從零開始的小型企業來說，它們的分量並不相同。這些分數是我們編輯團隊權衡可能的效果與所需心力後的評估，不是實測數據。

::ranking-table
---
title: "小型企業的 GEO 施力點（編輯評估）"
scoreLabel: "優先分數"
headers: ["影響力", "投入心力", "成本", "見效時間"]
rows:
  - name: "讓 AI 搜尋爬蟲進來（robots.txt 和防火牆）"
    score: 94
    cells: ["非常高", "低", "免費", "數天到數週"]
  - name: "用純文字寫出清楚、一致的事實"
    score: 90
    cells: ["高", "低", "免費", "數週"]
  - name: "用簡短、方便引述的段落回答真實的問題"
    score: 84
    cells: ["高", "中", "時間", "數週到數個月"]
  - name: "在可信的第三方網站上爭取提及和評價"
    score: 80
    cells: ["高", "高", "免費到低", "數個月"]
  - name: "加上結構化資料（schema 標記）"
    score: 70
    cells: ["中", "低到中", "免費", "數週"]
  - name: "用顧客使用的每一種語言發布內容"
    score: 66
    cells: ["中到高", "高", "時間或翻譯費用", "數個月"]
note: "結構化資料的分數比許多人預期的低，因為 AI 助理會先讀網頁上的文字；當事實已經寫得很清楚時，它的幫助最大。請參考 schema 標記教學。"
---
::

## 如何判斷商家在 AI 回答中的能見度

不是每一種出現方式的價值都一樣。測試 AI 助理時，請記錄您得到的是下列哪一種。

| 層級 | 實際呈現方式 | 價值 |
|---|---|---|
| **沒被提及** | 競爭對手被點名；您沒有 | 無 |
| **被提及但沒有連結** | 您的名稱出現在文字中 | 建立知名度；不會帶來點擊 |
| **被引用並附上連結** | 編號的來源，或連到您網頁的連結 | 知名度，加上可能帶來的造訪 |
| **第一個被推薦** | 被列為首選或唯一的建議 | 價值最高 |
| **被描述錯誤** | 地址、價格或服務寫錯 | 負面：請修正您的來源網頁和刊登資料 |

## GEO、AEO、LLMO 和 AIO：常見英文縮寫的含義

您會看到多個名稱，指的是互相重疊的概念。做法都一樣；這些名稱只是來自不同的圈子。

| 術語 | 全名 | 通常指的是 |
|---|---|---|
| **GEO** | Generative engine optimization（生成式引擎最佳化） | 被會撰寫回答的 AI 系統引用和推薦 |
| **AEO** | Answer engine optimization（答案引擎最佳化） | 爭取成為直接答案，包括精選摘要和語音回答 |
| **LLMO** | Large language model optimization（大型語言模型最佳化） | 影響語言模型描述品牌的方式 |
| **AIO** | AI optimization（AI 最佳化），也指 Google 的「AI Overviews」 | 依情境而定：泛指 AI 能見度，或是 Google 的那項功能 |

AEO 有一篇專門的教學：[AEO 是什麼？](/learn/what-is-aeo)

## 小型企業的 90 天 GEO 計畫

| 天數 | 重點 | 成果 |
|---|---|---|
| **第 1 到 14 天** | 存取與事實 | 已允許爬蟲；有一個清楚的網頁說明您賣什麼、在哪裡賣、賣給誰；各處的聯絡資料完全一致 |
| **第 15 到 45 天** | 問題與結構 | 在最重要的五個網頁加上 FAQ；為商家、產品、評價加上 schema |
| **第 46 到 75 天** | 其他地方的佐證 | 在重要的商家目錄上把檔案填寫完整；請最近的顧客留下評價；爭取一次在地提及或一個合作夥伴連結 |
| **第 76 到 90 天** | 衡量與調整 | 拿十個顧客問題去問三個 AI 助理；記錄誰被點名、引用了哪些來源；規劃下一季 |

## 實作範例（僅供說明）

香港一家花店問 ChatGPT：「中環哪裡可以訂到當天送達的花？」結果沒有被點名。查看被引用的來源後，花店發現 AI 助理倚重的是兩個在地商家目錄和一篇「最佳花店」文章，而這些地方都沒有列出它。它的網站只把地址放在頁尾的一張圖片裡，robots.txt 還封鎖了所有它不認得的爬蟲。

| 步驟 | 修改內容 | 解決了什麼 |
|---|---|---|
| 1 | 移除 robots.txt 中對搜尋爬蟲的全面封鎖 | AI 助理可以讀取網站 |
| 2 | 在首頁用純文字寫出地址、營業時間和當天送達的條件 | AI 助理可以引述這些事實 |
| 3 | 加上一則簡短的 FAQ：「可以當天送到中環嗎？」 | 一段隨時可被引述的內容 |
| 4 | 把兩個商家目錄的刊登資料填寫完整，並請「最佳花店」文章提及花店 | AI 助理原本就信任的第三方佐證 |
| 5 | 每個月重新測試 | 看出花店現在是否被點名 |

這個例子僅供說明，並非客戶的實際成果，也沒有任何 AI 助理保證會推薦你。它呈現的是做事的順序：先處理存取，再處理事實，最後是佐證。

## SEO 與 GEO 比較表

| | SEO | GEO |
|---|---|---|
| 目標 | 在列表中取得排名 | 在回答中被點名 |
| 重點 | 關鍵字、連結、網頁體驗 | 事實、回答、結構、提及 |
| 衡量指標 | 排名、點擊 | 提及、引用、評價傾向 |

完整的比較請見 [SEO vs GEO](/learn/seo-vs-geo)。

## 簡單的 GEO 檢查清單

::checklist
---
title: "從這裡開始"
items:
  - "寫一個 FAQ 區塊，回答顧客最常問的十個問題。"
  - "讓您的名稱、地址和電話號碼在網站、Google Business Profile 和商家目錄上完全一致。"
  - "確認 AI 搜尋爬蟲（OAI-SearchBot、Claude-SearchBot、PerplexityBot）沒有被封鎖。"
  - "為您的商家、產品和評價加上 schema 標記。"
  - "爭取被在地部落格、商家目錄和「最佳推薦」文章收錄或提及。"
  - "用顧客使用的每一種語言發布內容。"
  - "每個月拿顧客會問的問題去問 ChatGPT、Gemini 和 Perplexity 一次，並記錄結果。"
---
::

::callout{type="tip" title="最簡單的測試"}
問兩三個 AI 助理：「[你的城市]最好的[你的行業]有哪些？」記錄回答是否提及您的商家及引用了哪些來源，再根據來源清單安排後續工作。
::

## 常見錯誤

1. **無意間封鎖 AI 爬蟲**。資安工具和某些預設設定會這麼做。
2. **把事實藏在圖片或 PDF 裡**。機器讀文字最可靠。
3. **資料不一致**。過時的地址和電話號碼可能導致 AI 助理誤判。
4. **期待一夜之間就有變化**。累積提及需要數月。
5. **忽略非英語市場**。用中文、日文、韓文或泰文提出的問題，會從這些語言的來源找答案。請參考[亞洲語言的 SEO 與 GEO](/learn/asian-language-seo)。

## 下一步

先讀 [SEO vs GEO](/learn/seo-vs-geo)，再讀 [AI 助理如何選擇推薦對象](/learn/how-ai-assistants-choose-who-to-recommend)和[如何衡量 AI 能見度](/learn/measure-ai-visibility)。想知道您自己的商家目前處於什麼位置，請先做一次[免費 AI 能見度檢查](/free-check)。 您也可以[檢查 AI 爬蟲能否讀取您的網站](/tools)。
