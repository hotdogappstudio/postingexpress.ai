---
title: "中小商家网站上 robots.txt 与 sitemap.xml 的一致性"
description: "试点（n=300）：1% 声明了未返回 HTTP 200 的站点地图。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "91.3% 在 robots.txt 中声明了站点地图。"
  - "90.3% 的首个站点地图 URL 返回 200。"
  - "1% 声明了我们抓取失败的站点地图。"
  - "先修好失效的站点地图 URL，再操心冷门 AI 标识。"
faq:
  - q: "你们会校验站点地图里的每一个 URL 吗？"
    a: "不会。本试点只检查所声明的站点地图 URL 是否以 HTTP 200 响应。"
  - q: "缺少 Sitemap 行很致命吗？"
    a: "不会。爬虫仍可发现页面。能正常工作的已声明站点地图仍是良好习惯。"
related: ["ai-crawlers-robots-txt", "google-search-console-setup", "what-is-seo"]
cta:
  text: "看看你的 robots.txt 为爬虫与站点地图声明了什么。"
  button: "打开免费 robots.txt 检查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "bfd92fd0fe5d54ae"
translatedFromCard: "eef32bd3de1f2128"
---

指向失效站点地图的 robots.txt 会浪费爬虫时间。我们测量了中小商家网站是否**声明**站点地图，以及该 URL 是否**有响应**。

::stat-row
---
items:
  - value: "91.3%"
    label: "在 robots.txt 中至少声明一个 Sitemap: URL 的占比。"
    source: "SEOExpress.ai 站点地图一致性试点，2026 年 12 月（n=300）"
  - value: "90.3%"
    label: "首个已声明站点地图 URL 返回 HTTP 200 的占比。"
    source: "SEOExpress.ai 站点地图一致性试点，2026 年 12 月（n=300）"
  - value: "1%"
    label: "声明了站点地图但 URL 未返回 200 的占比。"
    source: "SEOExpress.ai 站点地图一致性试点，2026 年 12 月（n=300）"
---
::

## 结果（n=300 个中小商家网站）

| 检查项 | 占比 |
|---|---:|
| 缺少 robots.txt | 3% |
| 声明了 Sitemap: | 91.3% |
| 已声明站点地图返回 200 | 90.3% |
| 已声明但非 200 | 1% |
| 有 robots.txt 但无 Sitemap: 行 | 5.7% |

::bar-chart
---
title: "站点地图声明 vs 可达性"
unit: "%"
max: 100
items:
  - label: "声明了站点地图"
    value: 91.3
  - label: "站点地图返回 200"
    value: 90.3
  - label: "已声明但失效"
    value: 1
source: "SEOExpress.ai 站点地图一致性试点，2026 年 12 月（n=300）"
---
::

## 这意味着什么

1. **有声明却没有可用文件，是明确可修的问题。**
2. **Search Console 站点地图报告**仍然重要——本试点只是公开 HTTP 快照。
3. **遵守 robots.txt 的 AI 爬虫**也会看到这些 Sitemap 行。
4. 当站点地图 URL 重定向到错误时，**修复主机不匹配**（www 与裸域）。

## 工具

- [AI 爬虫 robots.txt 检查工具](/tools/robots-checker)
- 指南：[Google Search Console 设置](/learn/google-search-console-setup)

## 方法说明

- 中小商家 = 样本池中的 Shopify / WordPress / Wix 检测（最多 300）。
- 仅 robots.txt 中的第一个 Sitemap: URL。
- 该 URL 返回 HTTP 200 即计为通过（正文未完整校验为 XML 索引质量）。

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

本研究的汇总指标已冻结在产品仓库的 `research/benchmarks-2026/studies/sitemap-robots-coherence/summary.json`。共享抓取池位于 `research/benchmarks-2026/pool/results.jsonl`。我们不公布线索名单或邮箱。引用某个数字时，请写明研究标题、月份（2026 年 12 月），以及该数字旁打印的 **n**。

SEOExpress.ai 上的相关免费工具：[AI 爬虫 robots.txt 检查工具](/tools/robots-checker)、[llms.txt 生成器](/tools/llms-txt-generator) 和 [schema 标记生成器](/tools/schema-generator)。相关 Learn 指南包括 [AI 爬虫与 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 说明](/learn/llms-txt-explained) 和 [schema 标记](/learn/schema-markup-guide)。

## 结论

在这项 **n=300** 的中小商家试点中，**1%** 声明了我们抓取时未返回 200 的站点地图。这是可引用的卫生缺口——也是快速可修的收益。
