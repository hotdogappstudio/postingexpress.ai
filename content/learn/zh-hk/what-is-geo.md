---
title: "甚麼是 GEO？生成式引擎優化解說"
description: "GEO（生成式引擎優化）就是讓 ChatGPT、Gemini、Perplexity 和 AI Overviews 推薦你的方法。了解它如何運作，以及應該從何入手。"
level: beginner
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["beginner:2", "ai:1"]
takeaways:
  - "GEO 是指讓 AI 助手容易找到、理解你的生意，並在答案中推薦你的一套做法。"
  - "AI 助手會結合模型在訓練中學到的知識和即時網絡搜尋，所以在搜尋結果和可信來源中都能被看見，十分重要。"
  - "GEO 看重的是清晰的事實、直接的答案、結構化資料、容許 AI 爬蟲讀取，以及其他可信網站對你的提及。"
  - "要量度 GEO，可以向助手提出顧客會問的問題，並追蹤自己有沒有被提到。"
faq:
  - q: "GEO 是甚麼的縮寫？"
    a: "GEO 代表生成式引擎優化（generative engine optimization），即針對會撰寫答案的生成式 AI 系統進行優化，例如 ChatGPT、Gemini、Perplexity、Copilot 和 Claude。"
  - q: "GEO 與 AEO 或 LLMO 是同一回事嗎？"
    a: "它們是互有重疊的名稱，目標都一樣：在 AI 的答案中被提及和引用。做法大致相同，所以叫甚麼名稱並不重要，重要的是實際工作。"
  - q: "可以付費讓 ChatGPT 推薦我嗎？"
    a: "答案本身的推薦是買不到的。部分 AI 產品正在測試廣告，但自然的提及靠的是成為相關而且證據充分的來源。"
  - q: "GEO 對本地商戶有用嗎？"
    a: "有用。「附近最好的牙醫」或「香港哪裡有即日送花」這類問題，正是人們會向助手提出的推薦問題。商戶資料一致和評價是關鍵。"
related: ["seo-vs-geo", "how-ai-assistants-choose-who-to-recommend", "ai-crawlers-robots-txt", "geo-glossary"]
cta:
  text: "免費檢查 AI 能見度，看看 ChatGPT、Gemini 和 Perplexity 目前怎樣形容你的生意。"
  button: "檢查我的 AI 能見度"
translatedFrom: "4bf82edeb5bc30ac"
---

**GEO**（生成式引擎優化）是指讓 AI 助手容易找到、理解和推薦你的生意的一套做法。這些助手包括 ChatGPT、Google Gemini 和 AI Overviews、Perplexity、Microsoft Copilot、DeepSeek 和 Claude。

這些工具不再給你十條藍色連結，而是直接寫出一個答案。如果有人問「香港哪裡可以訂到即日送達的鮮花？」，助手會提到幾間花店的名字。GEO 就是讓你成為其中一個名字的方法。

## 為甚麼 GEO 現在很重要

愈來愈多人向 AI 查詢推薦、比較和「最佳」名單。Google 自己也在很多搜尋結果上方放置由 AI 撰寫的摘要。當 AI 摘要出現時，人們點擊進入網站的次數就會減少。

::stat-row
---
items:
  - value: "8% vs 15%"
    label: "有點擊一般搜尋結果的瀏覽所佔比例：出現 AI 摘要時為 8%，沒有出現時為 15%。"
    source: "Pew Research Center，2025 年 7 月（美國成年人，2025 年 3 月）"
    url: "https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/"
  - value: "1%"
    label: "在出現 AI 摘要的瀏覽中，用戶點擊了摘要內連結的比例。"
    source: "Pew Research Center，2025 年 7 月"
    url: "https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/"
  - value: "26% vs 16%"
    label: "看完搜尋頁面後，用戶隨即結束該次瀏覽的比例：有 AI 摘要時對比沒有 AI 摘要時。"
    source: "Pew Research Center，2025 年 7 月"
    url: "https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/"
---
::

Google 對這項研究的方法提出過異議，而且研究只反映美國一個月的瀏覽情況，所以請把它視為一個訊號，而不是預測。

因此，**在答案中被提及**的價值，正變得與在答案下方的列表中取得排名一樣高。

## AI 助手如何產生答案

助手最多會用到兩種知識來源，而兩者的比重因產品和問題而異。

| 來源 | 是甚麼 | 對你的意義 |
|---|---|---|
| **訓練資料** | 模型在推出前學習過的文字 | 改變得慢。關於你品牌的事實如果有力而且廣泛流傳，就有幫助。 |
| **即時搜尋（檢索）** | 助手在回答時搜尋網絡並閱讀網頁 | 較快見到影響。你的網頁必須可被爬取，而且便於引用。 |
| **你的指示和情境** | 用戶的問題、所在位置、過往紀錄 | 你無法控制，但本地資料準確會有幫助。 |

由於現今大部分助手都包含即時搜尋，**做好 SEO 是做好 GEO 的基礎**。搜尋引擎找不到的網頁，被引用的機會很低。詳情請閱讀 [AI 助手如何決定推薦誰](/learn/how-ai-assistants-choose-who-to-recommend)。

## 主要 AI 助手一覽

| 助手 | 開發商 | 會引用來源嗎？ | 備註 |
|---|---|---|---|
| ChatGPT | OpenAI | 會，在使用搜尋時 | 搜尋答案使用 OpenAI 的搜尋爬蟲（OAI-SearchBot） |
| Gemini 和 AI Overviews | Google | AI Overviews 會連結到來源 | 建基於 Google 搜尋；Google-Extended 是另一項獨立的控制設定 |
| Perplexity | Perplexity | 會，預設如此 | 大部分答案都會顯示附編號的來源連結 |
| Copilot | Microsoft | 會，經常引用 | 取用 Bing 的索引 |
| Claude | Anthropic | 啟用搜尋時會 | 瀏覽網絡時使用自家的搜尋爬蟲 |
| DeepSeek | DeepSeek | 視情況而定 | 在中文用戶之間很普及 |

功能和表現經常改變。請測試你自己的顧客所用的助手。

## 甚麼有助你獲得推薦

::process-steps
---
title: "GEO 的六個著力點"
items:
  - title: "清楚說明事實"
    body: "你賣甚麼、在哪裡、價錢、營業時間、服務對象。用純文字寫在網站上，不要只放在圖片或 PDF 裡。"
  - title: "回答真實的問題"
    body: "加入常見問題，並針對顧客真正會問的問題寫下簡短、直接的答案。助手偏好可以直接引用的段落。"
  - title: "加入結構化資料"
    body: "schema 標記把你的事實直接交給機器，不用它們猜測。請參閱 schema 標記教學。"
  - title: "讓合適的爬蟲進來"
    body: "如果你的 robots.txt 或防火牆封鎖了 AI 搜尋爬蟲，你就無法被引用。可用免費的 AI 爬蟲檢查工具查看。"
  - title: "在其他地方爭取提及"
    body: "評價、商戶名錄、本地傳媒和「最佳」名單，都讓助手知道其他人也認同你確實存在，而且做得好。"
  - title: "保持所有資料一致"
    body: "名稱、地址、電話和重要資料在每個地方都完全相同。互相矛盾的資料會令助手猶豫，或者把你的資料說錯。"
---
::

## 六個著力點的排名

六項都重要，但對一間從零開始的中小企來說，它們的分量並不相同。分數是我們編輯團隊衡量可能成效與所需工夫後作出的評估，並非量度所得的數據。

::ranking-table
---
title: "中小企的 GEO 著力點（編輯評估）"
scoreLabel: "優先分數"
headers: ["效果", "所需工夫", "成本", "見效時間"]
rows:
  - name: "讓 AI 搜尋爬蟲進來（robots.txt 和防火牆）"
    score: 94
    cells: ["非常高", "低", "免費", "數天至數星期"]
  - name: "用純文字寫明清晰、一致的事實"
    score: 90
    cells: ["高", "低", "免費", "數星期"]
  - name: "用簡短、便於引用的段落回答真實的問題"
    score: 84
    cells: ["高", "中", "時間", "數星期至數個月"]
  - name: "在可信的第三方網站上爭取提及和評價"
    score: 80
    cells: ["高", "高", "免費至低", "數個月"]
  - name: "加入結構化資料（schema 標記）"
    score: 70
    cells: ["中", "低至中", "免費", "數星期"]
  - name: "用顧客使用的每一種語言發佈內容"
    score: 66
    cells: ["中至高", "高", "時間或翻譯費用", "數個月"]
note: "結構化資料的分數比很多人預期的低，因為助手會先讀網頁上的文字；當事實本身已經清晰時，它的幫助最大。請參閱 schema 標記教學。"
---
::

## 怎樣才算在 AI 答案中被看見

不是每一次出現都有同等價值。測試助手時，記下你得到的是以下哪一種。

| 層次 | 實際情況 | 價值 |
|---|---|---|
| **沒有被提及** | 助手提到競爭對手，卻沒有提到你 | 無 |
| **被提及但沒有連結** | 你的名稱出現在文字中 | 建立知名度；沒有點擊 |
| **被引用並附連結** | 附編號的來源，或連到你網頁的連結 | 知名度，加上可能帶來的瀏覽 |
| **排第一位獲推薦** | 被列為首選或唯一的建議 | 價值最高 |
| **描述錯誤** | 地址、價錢或服務有錯 | 負面：修正你的來源網頁和商戶列表資料 |

## GEO、AEO、LLMO 和 AIO：一堆英文縮寫

你會見到好幾個名稱，所指的概念互有重疊。做法都是一樣的，只是不同圈子各有各的叫法。

| 術語 | 全寫 | 通常指 |
|---|---|---|
| **GEO** | 生成式引擎優化（Generative engine optimization） | 獲會撰寫答案的 AI 系統引用和推薦 |
| **AEO** | 答案引擎優化（Answer engine optimization） | 爭取成為直接答案，包括精選摘要和語音答案 |
| **LLMO** | 大型語言模型優化（Large language model optimization） | 影響語言模型對某個品牌的說法 |
| **AIO** | AI 優化（AI optimization，也指 Google 的「AI Overviews」） | 視乎上文下理：泛指 AI 能見度，或指 Google 這項功能 |

## 中小企的 90 日 GEO 計劃

| 日數 | 重點 | 成果 |
|---|---|---|
| **第 1 至 14 日** | 讀取權限和事實 | 已允許爬蟲進入；有一個清晰的頁面說明你賣甚麼、在哪裡、服務甚麼人；所有地方的聯絡資料完全相同 |
| **第 15 至 45 日** | 問題和結構 | 在最重要的五個頁面加入常見問題；為商戶、產品和評價加上 schema |
| **第 46 至 75 日** | 其他地方的佐證 | 在主要商戶名錄填妥檔案；邀請近期的顧客留下評價；取得一次本地提及或一條合作夥伴連結 |
| **第 76 至 90 日** | 量度和調整 | 向三個助手提出十條顧客問題；記下誰被提到、引用了哪些來源；規劃下一季 |

## 一個實例（僅作說明）

香港一間花店問 ChatGPT：「中環哪裡可以訂到即日送達的鮮花？」，結果沒有被提到。花店查看助手引用的來源後，發現助手倚賴兩個本地商戶名錄和一篇「最佳花店」文章，而這些地方都沒有收錄它。花店的網站只在頁尾的一張圖片中列出地址，而 robots.txt 更封鎖了所有它不認識的爬蟲。

| 步驟 | 改動 | 解決了甚麼 |
|---|---|---|
| 1 | 移除 robots.txt 中對搜尋爬蟲的全面封鎖 | 助手可以讀取網站 |
| 2 | 在首頁用純文字寫明地址、營業時間和即日送貨條款 | 助手可以引用這些事實 |
| 3 | 加入一條簡短的常見問題：「可以即日送到中環嗎？」 | 一段隨時可供引用的文字 |
| 4 | 填妥那兩個商戶名錄的商戶資料，並請那篇「最佳花店」文章提及花店 | 助手本來就信任的第三方佐證 |
| 5 | 每月重新測試 | 顯示花店現在有沒有被提到 |

這個例子僅作說明，並非客戶的實際成果，也沒有任何助手會保證推薦。它展示的是工作的先後次序：先解決讀取，再處理事實，然後是佐證。

## 一張表看懂 SEO 與 GEO

| | SEO | GEO |
|---|---|---|
| 目標 | 在列表中取得排名 | 在答案中被提到 |
| 重點 | 關鍵字、連結、網頁體驗 | 事實、答案、結構、提及 |
| 量度指標 | 排名、點擊 | 提及、引用、情感傾向 |

完整的比較見 [SEO 與 GEO](/learn/seo-vs-geo)。

## 簡單的 GEO 清單

::checklist
---
title: "從這裡開始"
items:
  - "寫一個常見問題部分，回答顧客最常問的十條問題。"
  - "確保你的名稱、地址和電話號碼在網站、Google Business Profile 和商戶名錄上完全相同。"
  - "檢查 AI 搜尋爬蟲（OAI-SearchBot、Claude-SearchBot、PerplexityBot）沒有被封鎖。"
  - "為你的商戶、產品和評價加上 schema 標記。"
  - "爭取本地網誌、商戶名錄和「最佳」文章收錄或提及你。"
  - "用顧客使用的每一種語言發佈內容。"
  - "每月一次，向 ChatGPT、Gemini 和 Perplexity 提出顧客會問的問題，並記下結果。"
---
::

::callout{type="tip" title="最簡單的測試"}
問兩三個助手：「[你的城市] 最好的 [你的行業] 有哪些？」留意你有沒有出現，以及助手引用了哪些來源。那份來源名單，就是你的待辦清單。
::

## 常見錯誤

1. **不知不覺封鎖了 AI 爬蟲**。保安工具和某些預設設定會這樣做。
2. **把事實藏在圖片或 PDF 裡**。機器讀文字最可靠。
3. **資料不一致**。舊地址和舊電話號碼會令助手混淆。
4. **期望一夜見效**。累積提及需要數個月。
5. **忽略非英語市場**。用中文、日文、韓文或泰文提出的問題，會用這些語言的來源來回答。請參閱[亞洲語言 SEO 與 GEO](/learn/asian-language-seo)。

## 下一步

先閱讀 [SEO 與 GEO](/learn/seo-vs-geo)，然後是 [AI 助手如何決定推薦誰](/learn/how-ai-assistants-choose-who-to-recommend)和[如何量度 AI 能見度](/learn/measure-ai-visibility)。
