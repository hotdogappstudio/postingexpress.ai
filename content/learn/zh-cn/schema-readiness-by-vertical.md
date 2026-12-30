---
title: "按行业划分的首页 schema 就绪度"
description: "对 138 个美妆、时尚、电子、食品与 B2B 网站，试点检查 Organization、Product 与 FAQ schema。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "五个行业，138 个可读网站。"
  - "无 schema 比率因行业而异——见结果表。"
  - "在许多样本中，首页 FAQPage 仍然少见。"
  - "在线上 HTML 中核实 JSON-LD，而不只是在应用界面里。"
faq:
  - q: "你们抓取了每一个产品页吗？"
    a: "没有。本试点仅限首页级 schema。"
  - q: "首页缺少 Product schema 算失败吗？"
    a: "不一定。许多品牌把 Product 标记放在产品 URL 上。首页缺少 Organization 才是更清晰的基线缺口。"
related: ["schema-markup-guide", "eeat-explained", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "为你的业务类型生成 JSON-LD。"
  button: "打开免费 schema 生成器"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "9835b1fe3f10c5bf"
translatedFromCard: "28374d7d680fcea6"
---

我们检查了五个行业——**美妆、时尚、电子、食品与 B2B**——的首页结构化数据，查找任意 schema、Organization/LocalBusiness、Product 与 FAQPage。

::stat-row
---
items:
  - value: "138"
    label: "本试点中五个行业样本所含网站数。"
    source: "SEOExpress.ai 按行业 schema 试点，2026 年 12 月"
  - value: "5"
    label: "用相同首页 schema 检查比较的行业数。"
    source: "SEOExpress.ai 按行业 schema 试点，2026 年 12 月"
  - value: "13.6%"
    label: "结果表第一行行业中的无 schema 比率（见完整表格）。"
    source: "SEOExpress.ai 按行业 schema 试点，2026 年 12 月"
---
::

## 按行业划分的结果

| 行业 | n | 无 schema | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
| beauty | 22 | 13.6% | 77.3% | 9.1% | 0% |
| fashion | 17 | 11.8% | 64.7% | 5.9% | 0% |
| electronics | 28 | 32.1% | 53.6% | 3.6% | 0% |
| food | 21 | 42.9% | 38.1% | 9.5% | 4.8% |
| b2b | 50 | 22% | 66% | 6% | 18% |

\*Organization 列包含 LocalBusiness 类型匹配。

::bar-chart
---
title: "无首页 schema 的占比"
unit: "%"
max: 100
items:
  - label: "美妆"
    value: 13.6
  - label: "时尚"
    value: 11.8
  - label: "电子"
    value: 32.1
  - label: "食品"
    value: 42.9
  - label: "B2B"
    value: 22
source: "SEOExpress.ai 按行业 schema 试点，2026 年 12 月"
---
::

## 这意味着什么

1. **行业博客可以引用无 schema 这一列**，当他们说「Y 类品牌中有 X% 未上线首页 JSON-LD」时。
2. **并非每个业务都需要首页 Product schema**——但 Organization 的清晰度通常需要。
3. 在许多样本中，**首页 FAQPage 仍然少见**；把 FAQ 放在问题所在的页面。
4. **生成标记，然后在线上 HTML 中核实。**

## 工具

- [Schema 标记生成器](/tools/schema-generator)
- 指南：[schema 标记指南](/learn/schema-markup-guide)

## 方法说明

- 仅首页 JSON-LD 与微数据（不是每一个产品 URL）。
- 行业标签来自抓取池中的精选名单。
- 仅可读网站；候选应答较少时 n 会变化。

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

本研究的汇总指标已冻结在产品仓库的 `research/benchmarks-2026/studies/schema-readiness-by-vertical/summary.json`。共享抓取池位于 `research/benchmarks-2026/pool/results.jsonl`。我们不公布线索名单或邮箱。引用某个数字时，请写明研究标题、月份（2026 年 12 月），以及该数字旁打印的 **n**。

SEOExpress.ai 上的相关免费工具：[AI 爬虫 robots.txt 检查工具](/tools/robots-checker)、[llms.txt 生成器](/tools/llms-txt-generator) 和 [schema 标记生成器](/tools/schema-generator)。相关 Learn 指南包括 [AI 爬虫与 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 说明](/learn/llms-txt-explained) 和 [schema 标记](/learn/schema-markup-guide)。

## 结论

在 **138** 个网站中，首页 schema 采用率仍因行业而异。把表格当作可引用的试点，而不是关于每个行业每个品牌的断言。
