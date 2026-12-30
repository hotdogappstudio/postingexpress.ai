---
title: "我们检查了 100 家标记为香港的 Shopify 店铺，看看它们是否已为 AI 搜索做好准备"
description: "原创试点研究：从公开的香港店铺名录中选出 100 个 Shopify 店面，检查 OAI-SearchBot、GPTBot、llms.txt 和首页结构化数据，并附上研究方法和坦诚的局限说明。"
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "在这次 100 家店铺的试点中，0% 在 robots.txt 中屏蔽了 OAI-SearchBot（ChatGPT 搜索）。"
  - "3% 屏蔽了 GPTBot；4% 没有 llms.txt；7% 的首页检测不到结构化数据。"
  - "Shopify 平台的默认设置，现在会在 /llms.txt 为许多较大的店铺提供 Agent Instructions。"
  - "爬虫在技术上能访问网站，不等于会被推荐，仍需另外衡量 AI 提及你的情况。"
faq:
  - q: "屏蔽 GPTBot 会让店铺从 ChatGPT 搜索中消失吗？"
    a: "仅凭这一点不会。OpenAI 的文档说明，OAI-SearchBot 用于 ChatGPT 搜索，GPTBot 用于训练。在这次试点中，我们只把屏蔽 OAI-SearchBot 视为“难以出现在 ChatGPT 搜索中”。"
  - q: "100 家店铺够吗？"
    a: "这是一份试点性质的一手资料，而不是全面普查。我们说明了抽样框架（StoreDetector 上标记为香港的名单），也说明有些候选店铺因为速率限制而无法读取。"
  - q: "你们有没有用付费 AI 给店铺打分？"
    a: "没有。批处理任务只下载首页、robots.txt 和 llms.txt，与我们公开工具所做的免费检查属于同一类。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "看看你自己的 robots.txt 是否允许 GPTBot、OAI-SearchBot 和其他 AI 爬虫。"
  button: "打开免费的 robots.txt 检查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "755d1d549fde9e62"
translatedFromCard: "2b1a7fdb7057788a"
---

我们对公开店铺名录中标记为香港、仍在营业的 100 个 Shopify 店面，做了一次**试点技术检查**。问题很简单：根据我们的扫描工具本来就会衡量的三个信号（robots.txt 中的爬虫规则、`llms.txt` 文件，以及首页的结构化数据标记），有多少店铺在 ChatGPT 眼中看起来是“隐形”的？

简短的答案并不是耸人听闻的标题。**100 家店铺中没有一家屏蔽 OAI-SearchBot**，也就是 OpenAI 文档中说明用于 ChatGPT 搜索的爬虫。少数店铺仍屏蔽 GPTBot（训练用），少数缺少首页结构化数据，也有少数没有 `llms.txt`。样本中大多数店铺已经允许与 ChatGPT 相关的爬虫，并提供结构化数据。

这是一次试点，不是对亚洲所有 Shopify 店铺的普查。以下数字只来自我们能完整读取的店铺。

::stat-row
---
items:
  - value: "0%"
    label: "在 100 家店铺的试点中，在 robots.txt 中屏蔽 OAI-SearchBot（ChatGPT 搜索）的比例。"
    source: "SEOExpress.ai AI 就绪度试点，2026 年 12 月（n=100 家 Shopify 店铺）"
  - value: "3%"
    label: "屏蔽 GPTBot（OpenAI 训练爬虫）的比例。"
    source: "SEOExpress.ai AI 就绪度试点，2026 年 12 月（n=100）"
  - value: "7%"
    label: "首页检测不到任何结构化数据标记的比例。"
    source: "SEOExpress.ai AI 就绪度试点，2026 年 12 月（n=100）"
---
::

## 我们衡量了什么

我们沿用公开工具和注册前扫描背后同一套免费、仅用 HTTP 的检查，没有调用付费 AI，也没有生成完整的客户 GEO 报告。

| 信号 | 我们如何读取 | 为什么重要 |
|---|---|---|
| **OAI-SearchBot** | 针对首页路径的 robots.txt 规则 | OpenAI 用来寻找可在 ChatGPT 搜索中引用的网站的爬虫 |
| **GPTBot** | 同一个 robots.txt 读取器 | 训练和模型数据收集，与搜索是两个不同的决定 |
| **ChatGPT-User** | 同一个 robots.txt 读取器 | 当有人让 ChatGPT 打开某个网页时，用来抓取该网页 |
| **llms.txt** | GET `/llms.txt`；如果内容不是 HTML 且超过 20 个字符，就算作存在 | 部分智能体会读取的纯文本地图；主要厂商并未全部确认会使用 |
| **结构化数据** | 首页上的 JSON-LD `@type` 和 microdata `itemtype` | 帮助机器理解商家、产品和常见问题 |

本研究所说的“难以出现在 ChatGPT 搜索中”，是指**OAI-SearchBot 被屏蔽**。单纯屏蔽 GPTBot 不会被视为在 ChatGPT 搜索中隐形，这与 OpenAI 文档中对训练爬虫和搜索爬虫的区分一致，也与我们产品中已显示的提示相符。

## 我们如何建立样本

1. 从公开的 [StoreDetector 香港 Shopify 名单](https://storedetector.com/shopify-stores/hong-kong)获取候选域名（按流量排名的表格，截至 2026 年 12 月中旬）。
2. 用我们的批处理脚本（`scripts/benchmark-ai-readiness.mjs`）检查每个候选域名：首页、robots.txt、llms.txt、Shopify 识别、结构化数据类型。
3. 保留平台识别器确认为 **Shopify** 且首页可以读取的店铺。
4. 按候选顺序，固定前 **100** 家确认为 Shopify 的店铺作为试点样本。

国家标记来自名录本身，而不是我们根据顶级域名（TLD）自行推断市场。名单上有些品牌面向国际销售；请把“标记为香港”视为抽样框架，而不是证明每个商家都只是本地店铺。

::callout{type="warning" title="试点的局限"}
我们无法纳入所有候选店铺：有些主机对自动抓取设置了速率限制或发起了验证（HTTP 429）。这次试点是我们完整读取的前 100 家 Shopify 店铺，而不是从该索引中全部 12,000 多家标记为香港的店铺中随机抽样。结果可能偏向会回应礼貌爬虫的店铺。
::

## 研究结果

### ChatGPT 爬虫

| 机器人 | 允许 | 屏蔽 |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

所以在这份可读取的样本中，**ChatGPT 搜索的访问几乎从未在 robots.txt 中被关闭**。剩下的差距在别处：内容质量、引用来源，以及人们提问时助手是否真的会提到这个品牌，而这正是完整的 AI 可见度扫描所衡量的，并不是这次技术试点的范围。

### llms.txt

| 存在 | 缺失 |
|---|---|
| 96 (96%) | 4 (4%) |

抽查显示，许多文件是 Shopify 风格、供购物智能体使用的“**Agent Instructions**”（Shop skill / UCP），而不是品牌手写的 llms.txt。按照我们的定义，这仍然算是真正的 `/llms.txt` 响应。这也意味着平台的默认设置，现在承担了许多小商家过去常常跳过的工作。

主要的 AI 厂商并未全部确认回答问题时会使用 llms.txt。请把缺少这个文件视为成本很低的修复，而不是你已经隐形的证据。

### 首页结构化数据

| 找到任何结构化数据类型 | 完全没有 |
|---|---|
| 93 (93%) | 7 (7%) |

大多数店面至少已提供 Organization（或类似类型）的 JSON-LD。少数首页没有结构化数据的店铺，是这次试点中较明确的技术缺失。

### 综合来看：“三项都弱”

**100 家中有 0 家**同时屏蔽 OAI-SearchBot、**又**缺少 llms.txt、**又**缺少结构化数据。在这份样本中，那种吓人的组合几乎没有出现。

::bar-chart
---
title: "100 家店铺试点中各项缺口的比例"
unit: "%"
max: 100
items:
  - label: "屏蔽 OAI-SearchBot"
    value: 0
  - label: "屏蔽 GPTBot"
    value: 3
  - label: "缺少 llms.txt"
    value: 4
  - label: "首页没有结构化数据"
    value: 7
source: "SEOExpress.ai AI 就绪度试点，2026 年 12 月（n=100 家 Shopify 店铺）"
---
::

## 这对 Shopify 商家意味着什么

1. **不要以为 robots.txt 是你在 ChatGPT 上的主要问题**。在这次试点中，它很少是问题所在。不过仍要用检查工具确认，因为默认设置和应用都会变化。
2. 如果你在意能否退出模型训练，请**单独检查 GPTBot**。有三家店铺屏蔽了它，但仍让搜索爬虫进入。
3. **在真正的首页上确认结构化数据**，而不只是在应用的设置界面中确认。有七家店铺的首页，我们检测不到任何结构化数据。
4. **llms.txt 现在已广泛出现在较大的 Shopify 店铺中**，通常来自平台的智能体文件。如果你的店铺没有，就生成一个；如果你的文件内容很笼统，仍然可以改进摘要和链接。
5. **技术就绪 ≠ 获得推荐**。允许爬虫并提供结构化数据，并不保证 ChatGPT 会提到你的名字。请用一份固定的提示词清单或可见度扫描，来衡量被提及的情况。

## 如何检查你自己的店铺

- [AI 爬虫 robots.txt 检查工具](/tools/robots-checker)：GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 等
- [llms.txt 生成器](/tools/llms-txt-generator)
- [结构化标记生成器](/tools/schema-generator)
- 延伸阅读：[应该允许哪些 AI 爬虫](/learn/ai-crawlers-robots-txt)、[llms.txt 详解](/learn/llms-txt-explained)、[结构化数据标记指南](/learn/schema-markup-guide)

## 研究方法说明

- **抓取日期**：2026 年 12 月 16–17 日（UTC）。
- **读取方式**：与我们免费检查工具相同的 robots.txt 逻辑（RFC 风格的分组和最长匹配规则）；根据首页 HTML 和响应头（必要时加上 DNS）识别 Shopify；从首页的 JSON-LD 和 microdata 读取结构化数据。
- **不使用 OpenRouter，也不做全站抓取**：本研究只看首页层面的信号。
- **可复现性**：汇总指标已固定保存在产品代码库的 `research/ai-readiness-2026/summary.json` 中。我们不会公开潜在客户名单或电子邮箱。

我们计划用同一个脚本把样本扩大到约 500 家店铺；如果各项缺口的比例发生变化，会发布更新。

## 总结

写给正在寻找一手资料的记者和运营者：**在我们于 2026 年 12 月检查的 100 家可读取、标记为香港的 Shopify 店铺中，0% 屏蔽了 ChatGPT 的搜索爬虫，3% 屏蔽了 GPTBot，4% 缺少 llms.txt，7% 缺少首页结构化数据**。真正值得关注的，与其说是“大家都隐形了”，不如说是“Shopify 的基本水平正在提高，所以差异化转向内容、引用来源，以及实际衡量到的 AI 提及”。
