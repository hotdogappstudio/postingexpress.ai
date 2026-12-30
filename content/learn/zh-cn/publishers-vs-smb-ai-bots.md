---
title: "谁更常屏蔽 AI 爬虫：出版商还是中小商家？"
description: "试点：62.9% 的出版商 vs 13% 的中小商家屏蔽了我们跟踪的至少一个 AI 爬虫。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "出版商任意 AI 屏蔽率：62.9%（n=35）。"
  - "中小商家任意 AI 屏蔽率：13%（n=100）。"
  - "训练爬虫与搜索爬虫应分开决定。"
  - "把出版商的 robots.txt 复制到店铺上，可能是错误的默认做法。"
faq:
  - q: "出版商的屏蔽「错了」吗？"
    a: "不一定。新闻编辑室常有授权与训练方面的顾虑。中小商家通常更优化可发现性。"
  - q: "你们把 Googlebot 算进去了吗？"
    a: "我们单独报告 Google-Extended。任意 AI 汇总聚焦于经典 Googlebot/Bingbot 之外的 AI 向标识。"
related: ["ai-crawlers-robots-txt", "which-sources-ai-cites", "measure-ai-visibility"]
cta:
  text: "检查你对 AI 爬虫的允许与屏蔽规则。"
  button: "打开免费 robots.txt 检查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "fb9a4b659d8279ef"
translatedFromCard: "c18f1c97a4c6600e"
---

新闻编辑室与独立出版商常辩论 AI 抓取。中小商家的 Shopify、WordPress 与 Wix 网站通常希望被发现。我们比较了两个框架下主要 AI 爬虫的屏蔽率。

::stat-row
---
items:
  - value: "62.9%"
    label: "屏蔽了我们跟踪的至少一个非 Google/Bing AI 爬虫的出版商占比。"
    source: "SEOExpress.ai 出版商 vs 中小商家试点，2026 年 12 月（n=35 出版商）"
  - value: "13%"
    label: "屏蔽了我们跟踪的至少一个非 Google/Bing AI 爬虫的中小商家占比。"
    source: "SEOExpress.ai 出版商 vs 中小商家试点，2026 年 12 月（n=100 中小商家）"
  - value: "42.9%"
    label: "出版商 GPTBot 屏蔽率。"
    source: "SEOExpress.ai 出版商 vs 中小商家试点，2026 年 12 月（n=35）"
---
::

## 屏蔽率

| 机器人 | 出版商（n=35） | 中小商家（n=100） |
|---|---:|---:|
| GPTBot | 42.9% | 4% |
| OAI-SearchBot | 25.7% | 3% |
| ClaudeBot | 57.1% | 7% |
| PerplexityBot | 42.9% | 6% |
| Google-Extended | 28.6% | 5% |
| CCBot | 57.1% | 9% |
| 我们跟踪的任意 AI 机器人* | 62.9% | 13% |

\*在任意 AI 汇总中，不包括把单独的 Googlebot/Bingbot 当作「AI 屏蔽」。

::bar-chart
---
title: "GPTBot 屏蔽率"
unit: "%"
max: 100
items:
  - label: "出版商"
    value: 42.9
  - label: "中小商家"
    value: 4
source: "SEOExpress.ai 出版商 vs 中小商家试点，2026 年 12 月"
---
::

## 这意味着什么

1. **出版商与中小商家的动机不同**——新闻域名上可预期更高的训练机器人屏蔽率。
2. **复制出版商 robots.txt 的中小商家**，可能无意中退出了他们想要的回答入口。
3. 在粘贴「屏蔽 AI」名单之前，**先比较 GPTBot 与 OAI-SearchBot**。
4. **这关乎访问，而不是引用质量。**

## 检查你的规则

- [AI 爬虫 robots.txt 检查工具](/tools/robots-checker)

## 方法说明

- 出版商框架：抓取池中精选的新闻/媒体域名。
- 中小商家框架：Shopify / WordPress / Wix 检测（以及带标签的框架）。
- 仅可读网站。

## 如何阅读这项试点研究

把每个百分比都当作我们**能够完整读取的网站**的快照，而不是整个互联网的普查。对自动化抓取限速、验证挑战或直接丢弃的主机，不会进入分母。这种偏差通常更有利于那些已经能回应礼貌爬虫的网站——对想要公平技术基线的运营者有用；若有人假装这些数字代表某个市场里的每家店铺，则不诚实。

当两个平台或市场并排比较时，请比较**同一信号**（例如 GPTBot 屏蔽情况），而不是把爬虫规则与内容质量主观判断混在一起。本系列研究刻意停留在我们免费工具已经暴露的 HTTP 层：robots.txt 判定、`llms.txt` 是否存在及简单质量分类、首页（有时还有博客）的 schema 类型、站点地图声明，以及语言属性。我们不会去问付费模型某个品牌是否“配得上”被引用。

如果某一列的 **n** 很小，引用时请说清楚。带诚实样本量的方向性 Wix 或出版商单元格仍值得发布；不值得把它夸成关于整个平台的刷屏结论。

## 这些信号对 GEO 为何仍然重要

生成式引擎优化不只是提示词列表和品牌提及。会浏览或检索的助手仍然需要**抓取**页面、解析结构，并判断业务是否清晰。一条 robots.txt 规则可以在你不知情时把你从面向搜索的爬虫中移除，同时仍允许训练爬虫——或者反过来。缺少 Organization schema 不会阻止抓取，但会去掉一个便于机器读取的“你是谁”标签。空的或套话式的 `llms.txt` 本身不会拖垮排名；它仍是一个低成本的入口，用来把代理指向你真正在意的页面。

这些修复都不能替代可量化的 AI 可见度（固定提示词、竞品提及、引用追踪）。它们只是去掉乌龙失误。本系列研究存在的意义，是让记者、代理机构和运营者可以引用**一手来源**，而不是反复转述轶事。

## 我们没有测量的内容

- 全站抓取、仅由 JavaScript 渲染的内容，或需登录的页面
- ChatGPT、Claude、Perplexity 或 Google AI Overviews 是否实际提到某个品牌
- 内容质量、E-E-A-T 叙事，或外链画像
- 付费广告、应用商店曝光，或电商市场刊登
- 精确的 CDN 或 WAF 厂商指纹（我们只描述 robots.txt 的聚类模式）

如果你需要提及数据，请运行可见度扫描或固定提示词面板。如果你需要页面文案帮助，那是与这项 HTTP 试点不同的产品工作。

## 看完数字后的实用清单

1. 打开线上的 `/robots.txt`，确认 GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot 和 Google-Extended 与你的意图一致。
2. 自己抓取 `/llms.txt`。若缺失，就生成一份。若只是通用代理占位文件，请补上真实摘要和重要 URL。
3. 查看首页源码中的 JSON-LD。至少确认有 Organization（或 LocalBusiness）；仅在页面内容确实支持时再添加 Product/FAQ/HowTo。
4. 确认任意 `Sitemap:` 行在你声明的确切主机上返回 HTTP 200。
5. 有意设置 `html lang`。只有在你真正拥有各语言/地区变体时才添加 hreflang。
6. 每次安全插件、CDN「AI bot」预设或主题变更后都重新检查——模板式屏蔽往往就在这些时候出现。

## 可复现性与引用

本研究的汇总指标已冻结在产品仓库的 `research/benchmarks-2026/studies/publishers-vs-smb-ai-bots/summary.json`。共享抓取池位于 `research/benchmarks-2026/pool/results.jsonl`。我们不公布线索名单或邮箱。引用某个数字时，请写明研究标题、月份（2026 年 12 月），以及该数字旁打印的 **n**。

SEOExpress.ai 上的相关免费工具：[AI 爬虫 robots.txt 检查工具](/tools/robots-checker)、[llms.txt 生成器](/tools/llms-txt-generator) 和 [schema 标记生成器](/tools/schema-generator)。相关 Learn 指南包括 [AI 爬虫与 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 说明](/learn/llms-txt-explained) 和 [schema 标记](/learn/schema-markup-guide)。

## 结论

出版商与中小商家屏蔽 AI 爬虫的比率并不相同。在本试点中（**35** 个出版商 vs **100** 个中小商家），当你解释为什么「媒体默认」robots.txt 不适合想要 AI 引流的店铺时，请使用该表。
