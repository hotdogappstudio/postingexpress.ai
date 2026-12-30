---
title: "100 家標記為香港的 Shopify 商店：AI 搜尋準備情況評估"
description: "原創試點研究：從公開的香港商店名錄中選出 100 個 Shopify 店面，檢查 OAI-SearchBot、GPTBot、llms.txt 和首頁結構化資料，並說明研究方法與限制。"
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "在這次 100 家商店的試點中，0% 在 robots.txt 中封鎖了 OAI-SearchBot（ChatGPT 搜尋）。"
  - "3% 封鎖了 GPTBot；4% 沒有 llms.txt；7% 的首頁偵測不到結構化資料。"
  - "Shopify 平台的預設設定，現在會在 /llms.txt 為許多較大型的商店提供 Agent Instructions。"
  - "爬蟲在技術上能存取網站，不等於會被推薦，仍需另外衡量 AI 提及您的情況。"
faq:
  - q: "封鎖 GPTBot 會讓商店從 ChatGPT 搜尋中消失嗎？"
    a: "單靠這一點不會。OpenAI 的文件說明，OAI-SearchBot 用於 ChatGPT 搜尋，GPTBot 用於訓練。在這次試點中，我們只把封鎖 OAI-SearchBot 視為「難以出現在 ChatGPT 搜尋中」。"
  - q: "100 家商店夠嗎？"
    a: "這是一份試點性質的第一手資料，而不是全面普查。我們清楚說明了抽樣框架（StoreDetector 上標記為香港的名單），也說明有些候選商店因為速率限制而無法讀取。"
  - q: "研究是否使用付費 AI 為商店評分？"
    a: "沒有。批次作業只下載首頁、robots.txt 和 llms.txt，與我們公開工具所做的免費檢查屬於同一類。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "檢查網站的 robots.txt 是否允許 GPTBot、OAI-SearchBot 和其他 AI 爬蟲。"
  button: "開啟免費的 robots.txt 檢查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "755d1d549fde9e62"
translatedFromCard: "2b1a7fdb7057788a"
---

我們對公開商店名錄中標記為香港、仍在營運的 100 個 Shopify 店面，做了一次**試點技術檢查**。問題很簡單：根據我們的掃描工具本來就會衡量的三個訊號（robots.txt 中的爬蟲規則、`llms.txt` 檔案，以及首頁的結構化資料標記），有多少商店在 ChatGPT 眼中看起來是「隱形」的？

研究結果並不如部分人預期般極端。**100 家商店中沒有一家封鎖 OAI-SearchBot**，也就是 OpenAI 文件中說明用於 ChatGPT 搜尋的爬蟲。少數商店仍封鎖 GPTBot（訓練用），少數缺少首頁結構化資料，也有少數沒有 `llms.txt`。樣本中大多數商店已經允許 ChatGPT 相關的爬蟲，並提供結構化資料。

這是一次試點，不是對亞洲所有 Shopify 商店的普查。以下數字只來自我們能完整讀取的商店。

::stat-row
---
items:
  - value: "0%"
    label: "在 100 家商店的試點中，於 robots.txt 封鎖 OAI-SearchBot（ChatGPT 搜尋）的比例。"
    source: "SEOExpress.ai AI 就緒度試點，2026 年 12 月（n=100 家 Shopify 商店）"
  - value: "3%"
    label: "封鎖 GPTBot（OpenAI 訓練用爬蟲）的比例。"
    source: "SEOExpress.ai AI 就緒度試點，2026 年 12 月（n=100）"
  - value: "7%"
    label: "首頁偵測不到任何結構化資料標記的比例。"
    source: "SEOExpress.ai AI 就緒度試點，2026 年 12 月（n=100）"
---
::

## 我們衡量了什麼

我們沿用公開工具和註冊前掃描背後同一套免費、只用 HTTP 的檢查，沒有呼叫付費 AI，也沒有產生完整的客戶 GEO 報告。

| 訊號 | 判讀方式 | 為什麼重要 |
|---|---|---|
| **OAI-SearchBot** | 針對首頁路徑的 robots.txt 規則 | OpenAI 用來尋找可在 ChatGPT 搜尋中引用之網站的爬蟲 |
| **GPTBot** | 同一個 robots.txt 讀取器 | 訓練與模型資料收集，和搜尋是兩個不同的決定 |
| **ChatGPT-User** | 同一個 robots.txt 讀取器 | 當有人請 ChatGPT 開啟某個網頁時，用來抓取該網頁 |
| **llms.txt** | GET `/llms.txt`；若內容不是 HTML 且超過 20 個字元，就算作存在 | 部分代理會讀取的純文字地圖；主要供應商並未全部確認會使用 |
| **結構化資料** | 首頁上的 JSON-LD `@type` 和 microdata `itemtype` | 幫助機器理解商家、產品和常見問題 |

本研究所說的「難以出現在 ChatGPT 搜尋中」，是指**OAI-SearchBot 被封鎖**。單純封鎖 GPTBot 不會被視為在 ChatGPT 搜尋中隱形，這與 OpenAI 文件中對訓練爬蟲和搜尋爬蟲的區分一致，也與我們產品中已顯示的提示相符。

## 我們如何建立樣本

1. 從公開的 [StoreDetector 香港 Shopify 名單](https://storedetector.com/shopify-stores/hong-kong)取得候選網域（依流量排名的表格，截至 2026 年 12 月中旬）。
2. 用我們的批次腳本（`scripts/benchmark-ai-readiness.mjs`）檢查每個候選網域：首頁、robots.txt、llms.txt、Shopify 偵測、結構化資料類型。
3. 保留平台偵測器確認為 **Shopify** 且首頁可以讀取的商店。
4. 依候選順序，固定前 **100** 家確認為 Shopify 的商店作為試點樣本。

國家標記來自名錄本身，而不是我們根據頂級網域（TLD）自行推斷市場。名單上有些品牌在國際間銷售；請把「標記為香港」視為抽樣框架，而不是證明每個商家都只是本地商店。

::callout{type="warning" title="試點的限制"}
我們無法納入所有候選商店：有些主機對自動抓取設下速率限制或進行驗證挑戰（HTTP 429）。這次試點是我們完整讀取的前 100 家 Shopify 商店，而不是從該索引中全部 12,000 多家標記為香港的商店隨機抽樣。樣本可能偏向會回應合規爬蟲的商店。
::

## 研究結果

### ChatGPT 爬蟲

| 機器人 | 允許 | 封鎖 |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

所以在這份可讀取的樣本中，**ChatGPT 搜尋的存取幾乎從未在 robots.txt 中被關閉**。其餘差異在於內容品質、引用來源，以及使用者提問時 AI 助理是否實際提及品牌。這些項目可透過完整的 AI 能見度掃描衡量，但不在本次技術試點的範圍內。

### llms.txt

| 存在 | 缺少 |
|---|---|
| 96 (96%) | 4 (4%) |

抽查顯示，許多檔案是 Shopify 風格、供購物代理使用的「**Agent Instructions**」（Shop skill / UCP），而不是手寫的品牌 llms.txt。按照我們的定義，這仍然算是真正的 `/llms.txt` 回應。這也代表平台的預設設定，如今可自動完成許多小型商家過去經常略過的工作。

主要的 AI 供應商並未全部確認回答問題時會使用 llms.txt。請把缺少這個檔案視為成本很低的修正，而不是您已經隱形的證據。

### 首頁結構化資料

| 找到任何結構化資料類型 | 完全沒有 |
|---|---|
| 93 (93%) | 7 (7%) |

大多數店面至少已提供 Organization（或類似類型）的 JSON-LD。少數首頁沒有結構化資料的商店，是這次試點中較明確的技術缺失。

### 綜合來看：「三項都弱」

**100 家中有 0 家**同時封鎖 OAI-SearchBot、**又**缺少 llms.txt、**又**缺少結構化資料。本次樣本中並未出現上述三項問題並存的情況。

::bar-chart
---
title: "100 家商店試點中各項缺口的比例"
unit: "%"
max: 100
items:
  - label: "封鎖 OAI-SearchBot"
    value: 0
  - label: "封鎖 GPTBot"
    value: 3
  - label: "缺少 llms.txt"
    value: 4
  - label: "首頁沒有結構化資料"
    value: 7
source: "SEOExpress.ai AI 就緒度試點，2026 年 12 月（n=100 家 Shopify 商店）"
---
::

## 這對 Shopify 商家代表什麼

1. **不要以為 robots.txt 是您在 ChatGPT 上的主要問題**。在這次試點中，它很少是問題所在。不過仍要用檢查工具確認，因為預設設定和應用程式都會改變。
2. 如果您在意是否退出模型訓練，請**另外檢查 GPTBot**。有三家商店封鎖了它，但仍讓搜尋爬蟲進入。
3. **在真正的首頁上確認結構化資料**，而不只是在應用程式的設定畫面中確認。有七家商店的首頁，我們偵測不到任何結構化資料。
4. **llms.txt 現在已廣泛出現在較大型的 Shopify 商店**，通常是透過平台的代理檔案。如果您的商店沒有，就產生一個；如果您的檔案內容很籠統，仍然可以改善摘要和連結。
5. **技術就緒 ≠ 獲得推薦**。允許爬蟲並提供結構化資料，並不保證 ChatGPT 會提到您的名字。請用一份固定的提示詞清單或能見度掃描，來衡量被提及的情況。

## 如何檢查您自己的商店

- [AI 爬蟲 robots.txt 檢查工具](/tools/robots-checker)：GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 等等
- [llms.txt 產生器](/tools/llms-txt-generator)
- [結構化資料標記產生器](/tools/schema-generator)
- 延伸閱讀：[應該允許哪些 AI 爬蟲](/learn/ai-crawlers-robots-txt)、[llms.txt 詳解](/learn/llms-txt-explained)、[結構化資料標記指南](/learn/schema-markup-guide)

## 研究方法說明

- **抓取日期**：2026 年 12 月 16–17 日（UTC）。
- **讀取方式**：與我們免費檢查工具相同的 robots.txt 邏輯（RFC 風格的群組與最長匹配規則）；根據首頁 HTML 和標頭（必要時加上 DNS）偵測 Shopify；從首頁的 JSON-LD 和 microdata 讀取結構化資料。
- **不使用 OpenRouter，也不做全站抓取**：本研究只看首頁層級的訊號。
- **可重現性**：彙總指標已固定保存在產品程式庫的 `research/ai-readiness-2026/summary.json` 中。我們不會公開潛在客戶名單或電子郵件。

我們計劃用同一個腳本把樣本擴大到約 500 家商店；如果各項缺口的比例有所變化，會發布更新。

## 總結

給正在尋找第一手資料的記者和經營者：**在我們於 2026 年 12 月檢查的 100 家可讀取、標記為香港的 Shopify 商店中，0% 封鎖了 ChatGPT 的搜尋爬蟲，3% 封鎖了 GPTBot，4% 缺少 llms.txt，7% 缺少首頁結構化資料**。值得關注的現象，與其說是「大家都隱形了」，不如說是「Shopify 的基本水準正在提高，所以差異化轉向內容、引用來源，以及實際衡量到的 AI 提及」。
