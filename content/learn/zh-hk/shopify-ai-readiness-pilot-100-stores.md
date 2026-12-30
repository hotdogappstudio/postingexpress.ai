---
title: "我們檢查了 100 間標記為香港的 Shopify 網店，看看它們是否已為 AI 搜尋做好準備"
description: "原創試點研究：從公開的香港網店名錄中選出 100 個 Shopify 店面，檢查 OAI-SearchBot、GPTBot、llms.txt 和首頁結構化標記，並附上研究方法和坦白的限制說明。"
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "在這次 100 間網店的試點中，0% 在 robots.txt 封鎖了 OAI-SearchBot（ChatGPT 搜尋）。"
  - "3% 封鎖了 GPTBot；4% 沒有 llms.txt；7% 的首頁偵測不到結構化標記。"
  - "Shopify 平台的預設設定，現在會在 /llms.txt 為不少較大型的網店提供 Agent Instructions。"
  - "爬蟲在技術上能存取網站，不等於會獲推薦，仍然要另外量度 AI 有沒有提及你。"
faq:
  - q: "封鎖 GPTBot 會令網店在 ChatGPT 搜尋中消失嗎？"
    a: "單靠這一點不會。OpenAI 的文件說明，OAI-SearchBot 用於 ChatGPT 搜尋，GPTBot 用於訓練。在這次試點中，我們只把封鎖 OAI-SearchBot 視為「難以在 ChatGPT 搜尋中出現」。"
  - q: "100 間網店足夠嗎？"
    a: "這是一份試點性質的第一手資料，並不是全面普查。我們清楚列明了抽樣框架（StoreDetector 上標記為香港的名單），也說明有些候選網店因為速率限制而無法讀取。"
  - q: "你們有沒有用付費 AI 為網店評分？"
    a: "沒有。批次工作只會下載首頁、robots.txt 和 llms.txt，與我們公開工具所做的免費檢查屬於同一類。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "看看你自己的 robots.txt 有沒有容許 GPTBot、OAI-SearchBot 和其他 AI 爬蟲。"
  button: "打開免費的 robots.txt 檢查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "755d1d549fde9e62"
translatedFromCard: "2b1a7fdb7057788a"
---

我們對公開網店名錄中標記為香港、仍在營業的 100 個 Shopify 店面，做了一次**試點技術檢查**。問題很簡單：根據我們的掃描工具本來就會量度的三個訊號（robots.txt 中的爬蟲規則、`llms.txt` 檔案，以及首頁的結構化標記），有多少網店在 ChatGPT 眼中看來是「隱形」的？

簡單的答案並不是嚇人的標題。**100 間網店中沒有一間封鎖 OAI-SearchBot**，即是 OpenAI 文件中說明用於 ChatGPT 搜尋的爬蟲。少數網店仍然封鎖 GPTBot（訓練用），少數缺少首頁結構化標記，也有少數沒有 `llms.txt`。樣本中大部分網店已經容許與 ChatGPT 相關的爬蟲，並提供結構化資料。

這是一次試點，並不是亞洲所有 Shopify 網店的普查。以下數字只來自我們能夠完整讀取的網店。

::stat-row
---
items:
  - value: "0%"
    label: "在 100 間網店的試點中，在 robots.txt 封鎖 OAI-SearchBot（ChatGPT 搜尋）的比例。"
    source: "SEOExpress.ai AI 準備度試點，2026 年 12 月（n=100 間 Shopify 網店）"
  - value: "3%"
    label: "封鎖 GPTBot（OpenAI 訓練用爬蟲）的比例。"
    source: "SEOExpress.ai AI 準備度試點，2026 年 12 月（n=100）"
  - value: "7%"
    label: "首頁偵測不到任何結構化標記的比例。"
    source: "SEOExpress.ai AI 準備度試點，2026 年 12 月（n=100）"
---
::

## 我們量度了甚麼

我們沿用公開工具和註冊前掃描背後同一套免費、只用 HTTP 的檢查，沒有調用付費 AI，也沒有製作完整的客戶 GEO 報告。

| 訊號 | 我們怎樣讀取 | 為甚麼重要 |
|---|---|---|
| **OAI-SearchBot** | 針對首頁路徑的 robots.txt 規則 | OpenAI 用來尋找可在 ChatGPT 搜尋中引用的網站的爬蟲 |
| **GPTBot** | 同一個 robots.txt 讀取器 | 訓練和模型資料收集，與搜尋是兩個不同的決定 |
| **ChatGPT-User** | 同一個 robots.txt 讀取器 | 當有人叫 ChatGPT 打開某個網頁時，用來擷取該網頁 |
| **llms.txt** | GET `/llms.txt`；如果內容不是 HTML 而且超過 20 個字元，就當作存在 | 部分代理會讀取的純文字地圖；主要供應商未全部確認會使用 |
| **結構化標記** | 首頁上的 JSON-LD `@type` 和 microdata `itemtype` | 幫助機器理解商戶、產品和常見問題 |

本研究所說的「難以在 ChatGPT 搜尋中出現」，是指**OAI-SearchBot 被封鎖**。單單封鎖 GPTBot 不會被視為在 ChatGPT 搜尋中隱形，這與 OpenAI 文件中對訓練爬蟲和搜尋爬蟲的劃分一致，也與我們產品內已顯示的提示相符。

## 我們怎樣建立樣本

1. 從公開的 [StoreDetector 香港 Shopify 名單](https://storedetector.com/shopify-stores/hong-kong)取得候選域名（按流量排名的表格，截至 2026 年 12 月中旬）。
2. 用我們的批次腳本（`scripts/benchmark-ai-readiness.mjs`）檢查每個候選域名：首頁、robots.txt、llms.txt、Shopify 偵測、結構化標記類型。
3. 保留平台偵測器確認是 **Shopify** 而且首頁可以讀取的網店。
4. 按候選次序，固定首 **100** 間確認為 Shopify 的網店作為試點樣本。

國家標記來自名錄本身，並不是我們按頂級域名（TLD）自行推斷市場。名單上有些品牌在國際市場銷售；請把「標記為香港」視為抽樣框架，而不是證明每個商戶都只是本地小店。

::callout{type="warning" title="試點的限制"}
我們無法納入所有候選網店：有些主機對自動擷取設下速率限制或要求驗證（HTTP 429）。這次試點是我們完整讀取的首 100 間 Shopify 網店，並不是從該索引全部 12,000 多間標記為香港的網店中隨機抽樣。結果可能偏向會回應有禮貌爬蟲的網店。
::

## 研究結果

### ChatGPT 爬蟲

| 機械人 | 容許 | 封鎖 |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

所以在這份可讀取的樣本中，**ChatGPT 搜尋的存取幾乎從來沒有在 robots.txt 中被關掉**。餘下的差距在其他地方：內容質素、引用來源，以及有人發問時助手會不會真的提到這個品牌，而這正是完整的 AI 能見度掃描所量度的，並不是這次技術試點的範圍。

### llms.txt

| 存在 | 缺少 |
|---|---|
| 96 (96%) | 4 (4%) |

抽查顯示，不少檔案是 Shopify 式、供購物代理使用的「**Agent Instructions**」（Shop skill / UCP），而不是品牌親手撰寫的 llms.txt。按我們的定義，這仍然算是真正的 `/llms.txt` 回應。這也代表平台的預設設定，現在已包辦了很多小型商戶以往常常略過的工作。

主要的 AI 供應商並未全部確認回答問題時會使用 llms.txt。請把缺少這個檔案當作成本很低的修正，而不是你已經隱形的證據。

### 首頁結構化標記

| 找到任何結構化標記類型 | 完全沒有 |
|---|---|
| 93 (93%) | 7 (7%) |

大部分店面至少已提供 Organization（或類似類型）的 JSON-LD。少數首頁沒有結構化標記的網店，是這次試點中較明顯的技術缺失。

### 綜合來看：「三項都弱」

**100 間中有 0 間**同時封鎖 OAI-SearchBot、**又**缺少 llms.txt、**又**缺少結構化標記。在這份樣本中，那個嚇人的組合幾乎沒有出現。

::bar-chart
---
title: "100 間網店試點中各項缺口的比例"
unit: "%"
max: 100
items:
  - label: "封鎖 OAI-SearchBot"
    value: 0
  - label: "封鎖 GPTBot"
    value: 3
  - label: "缺少 llms.txt"
    value: 4
  - label: "首頁沒有結構化標記"
    value: 7
source: "SEOExpress.ai AI 準備度試點，2026 年 12 月（n=100 間 Shopify 網店）"
---
::

## 這對 Shopify 商戶有甚麼意義

1. **不要以為 robots.txt 是你在 ChatGPT 上的主要問題**。在這次試點中，它很少是問題所在。不過仍然要用檢查工具確認，因為預設設定和應用程式都會改變。
2. 如果你在意能否退出模型訓練，請**另外檢查 GPTBot**。有三間網店封鎖了它，但仍然讓搜尋爬蟲進入。
3. **在真正的首頁上確認結構化標記**，而不只是在應用程式的設定畫面確認。有七間網店的首頁，我們偵測不到任何結構化標記。
4. **llms.txt 現在已廣泛出現在較大型的 Shopify 網店**，通常是透過平台的代理檔案。如果你的網店沒有，就產生一個；如果你的檔案內容很籠統，仍然可以改善摘要和連結。
5. **技術準備好 ≠ 獲得推薦**。容許爬蟲並提供結構化標記，並不保證 ChatGPT 會說出你的名字。請用一份固定的提示詞清單或能見度掃描，量度你被提及的情況。

## 怎樣檢查你自己的網店

- [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)：GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 等等
- [llms.txt 產生器](/tools/llms-txt-generator)
- [結構化標記產生器](/tools/schema-generator)
- 延伸閱讀：[應該容許哪些 AI 爬蟲](/learn/ai-crawlers-robots-txt)、[llms.txt 詳解](/learn/llms-txt-explained)、[結構化標記教學](/learn/schema-markup-guide)

## 研究方法說明

- **擷取日期**：2026 年 12 月 16–17 日（UTC）。
- **讀取方式**：與我們免費檢查工具相同的 robots.txt 邏輯（RFC 式的群組和最長匹配規則）；根據首頁 HTML 和標頭（有需要時加上 DNS）偵測 Shopify；從首頁的 JSON-LD 和 microdata 讀取結構化標記。
- **沒有使用 OpenRouter，也沒有擷取整個網站**：本研究只看首頁層面的訊號。
- **可重現性**：彙總指標已固定保存在產品程式庫的 `research/ai-readiness-2026/summary.json` 中。我們不會公開潛在客戶名單或電郵。

我們計劃用同一個腳本把樣本擴大至約 500 間網店；如果各項缺口的比例有變，會發布更新。

## 總結

給正在尋找第一手資料的記者和營運者：**在我們於 2026 年 12 月檢查的 100 間可讀取、標記為香港的 Shopify 網店中，0% 封鎖了 ChatGPT 的搜尋爬蟲，3% 封鎖了 GPTBot，4% 缺少 llms.txt，7% 缺少首頁結構化標記**。真正有趣的故事，與其說是「大家都隱形了」，不如說是「Shopify 的基本水平正在提高，所以要突圍，就要靠內容、引用來源和實際量度到的 AI 提及」。
