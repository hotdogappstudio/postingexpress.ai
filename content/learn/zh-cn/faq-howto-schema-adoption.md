---
title: "WordPress 与 Shopify 博客上的 FAQ 与 HowTo schema 采用情况"
description: "试点：在发现的博客上的 FAQPage——WordPress 1.9%（n=52），Shopify 0.7%（n=150）。"
level: intermediate
topic: content
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "WordPress 博客 URL 上的 FAQ：1.9%（n=52）。"
  - "Shopify 博客 URL 上的 FAQ：0.7%（n=150）。"
  - "首页 FAQ/HowTo 仍然少见。"
  - "只标记页面上真实存在的 FAQ 与操作指南。"
faq:
  - q: "如果网站没有博客怎么办？"
    a: "我们仍把它计入 n。博客发现率会更低；博客 schema 比率是在完整平台样本中计算的。"
  - q: "FAQ schema 能保证进入 AI Overviews 吗？"
    a: "不能。它可以帮助机器理解问答内容；是否被引用还取决于许多其他因素。"
related: ["schema-markup-guide", "query-fan-out-ai-overviews", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "在适合的页面添加 FAQ 或 HowTo JSON-LD。"
  button: "打开免费 schema 生成器"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "a3ea22a096c6070c"
translatedFromCard: "2f9640902a5f2344"
---

FAQPage 与 HowTo 标记常出现在「AI Overview 就绪」清单里。我们在 WordPress 与 Shopify 样本的**首页**以及**可发现的博客 URL**上查找这些类型。

::stat-row
---
items:
  - value: "1.9%"
    label: "在发现的博客 URL 上带有 FAQPage 的 WordPress 网站占比。"
    source: "SEOExpress.ai FAQ/HowTo schema 试点，2026 年 12 月（n=52 WordPress）"
  - value: "0.7%"
    label: "在发现的博客 URL 上带有 FAQPage 的 Shopify 网站占比。"
    source: "SEOExpress.ai FAQ/HowTo schema 试点，2026 年 12 月（n=150 Shopify）"
  - value: "17.3%"
    label: "在发现的博客 URL 上带有 Article/BlogPosting 的 WordPress 网站占比。"
    source: "SEOExpress.ai FAQ/HowTo schema 试点，2026 年 12 月（n=52）"
---
::

## WordPress（n=52）

| 信号 | 占比 |
|---|---:|
| 发现博客 URL | 88.5% |
| 首页 FAQPage | 13.5% |
| 首页 HowTo | 0% |
| 博客 URL 上的 FAQPage | 1.9% |
| 博客 URL 上的 HowTo | 1.9% |
| 博客 URL 上的 Article/BlogPosting | 17.3% |

## Shopify（n=150）

| 信号 | 占比 |
|---|---:|
| 发现博客 URL | 90.7% |
| 首页 FAQPage | 3.3% |
| 首页 HowTo | 0.7% |
| 博客 URL 上的 FAQPage | 0.7% |
| 博客 URL 上的 HowTo | 0% |
| 博客 URL 上的 Article/BlogPosting | 17.3% |

::bar-chart
---
title: "发现的博客 URL 上的 FAQPage"
unit: "%"
max: 100
items:
  - label: "WordPress"
    value: 1.9
  - label: "Shopify"
    value: 0.7
source: "SEOExpress.ai FAQ/HowTo schema 试点，2026 年 12 月"
---
::

## 这意味着什么

1. **首页 FAQ 标记很少见**——把 FAQ schema 放在真正回答问题的页面上。
2. 在许多样本中，**博客上的 Article schema 比 FAQ/HowTo 更常见**。
3. **没有分步内容时，不要凭空添加 HowTo 标记**。
4. **结构化数据有助于清晰表达**；它并不保证获得 AI Overview 引用。

## 工具

- [Schema 标记生成器](/tools/schema-generator)
- 指南：[schema 标记](/learn/schema-markup-guide)、[查询扇出](/learn/query-fan-out-ai-overviews)

## 方法说明

- 博客探测会尝试常见路径（`/blog`、`/blogs/news` 等）以及少量首页链接。
- 若没有博客 URL 应答，该站的博客 schema 指标保持为零。
- 不使用 OpenRouter。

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

本研究的汇总指标已冻结在产品仓库的 `research/benchmarks-2026/studies/faq-howto-schema-adoption/summary.json`。共享抓取池位于 `research/benchmarks-2026/pool/results.jsonl`。我们不公布线索名单或邮箱。引用某个数字时，请写明研究标题、月份（2026 年 12 月），以及该数字旁打印的 **n**。

SEOExpress.ai 上的相关免费工具：[AI 爬虫 robots.txt 检查工具](/tools/robots-checker)、[llms.txt 生成器](/tools/llms-txt-generator) 和 [schema 标记生成器](/tools/schema-generator)。相关 Learn 指南包括 [AI 爬虫与 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 说明](/learn/llms-txt-explained) 和 [schema 标记](/learn/schema-markup-guide)。

## 结论

在本试点中，可发现博客上的 FAQ/HowTo 采用仍有限（**52** 个 WordPress + **150** 个 Shopify）。当你主张为真实问答与教程做标记——而不是到处洒 schema——时，请引用平台表格。
