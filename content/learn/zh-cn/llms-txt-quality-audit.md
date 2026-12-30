---
title: "llms.txt 质量审计：有文件不等于有用"
description: "对 200 个在线 llms.txt 文件分类的试点：64.5% 为 Shopify 代理风格，32.5% 为品牌地图。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "64.5% 的抽样文件看起来像 Shopify 代理指令。"
  - "32.5% 看起来像品牌风格地图。"
  - "更广的在线样本池中有 25% 缺少 llms.txt。"
  - "有文件并不能证明提供方会使用它。"
faq:
  - q: "Shopify 代理式的 llms.txt「不好」吗？"
    a: "它仍是真实文件。对购物代理的帮助可能超过手写品牌地图。若你想掌控品牌叙事，请改进摘要与链接。"
  - q: "所有 AI 系统都会读取 llms.txt 吗？"
    a: "并非所有提供方都已确认会使用。把它当作可选的清晰度信号，而不是排名保证。"
related: ["llms-txt-explained", "ai-crawlers-robots-txt", "schema-markup-guide"]
cta:
  text: "为重要页面构建更清晰的 llms.txt。"
  button: "打开免费 llms.txt 生成器"
  to: "/tools/llms-txt-generator"
editor: true
translatedFrom: "5a0295610fc9a229"
translatedFromCard: "c81b1d9d12bf080c"
---

许多网站现在会在 `/llms.txt` 返回内容。**有文件不等于有质量。** 我们把抓取中最多 200 个在线文件分为 Shopify 风格代理指令、品牌地图、短套话，以及其他。

::stat-row
---
items:
  - value: "64.5%"
    label: "看起来像 Shopify / 代理指令默认内容的抽样 llms.txt 占比。"
    source: "SEOExpress.ai llms.txt 质量审计，2026 年 12 月（n=200）"
  - value: "32.5%"
    label: "看起来像品牌风格地图（标题 + 链接 / 页面列表）的占比。"
    source: "SEOExpress.ai llms.txt 质量审计，2026 年 12 月（n=200）"
  - value: "0%"
    label: "属于极短套话的占比。"
    source: "SEOExpress.ai llms.txt 质量审计，2026 年 12 月（n=200）"
---
::

## 分类（存在文件的 n=200）

| 类别 | 占比 |
|---|---:|
| Shopify / 代理指令 | 64.5% |
| 品牌风格地图 | 32.5% |
| 短套话 | 0% |
| 其他 | 3% |

在更广的在线样本池（544 个网站）中，按我们的定义有 **25%** 没有合格的 `llms.txt`。

::callout{type="warning" title="llms.txt 不能证明什么"}
主要 AI 提供方并非都已确认在回答问题时会使用 llms.txt。一份扎实的文件仍是低成本的清晰度收益；缺少文件并不能证明你不可见。
::

## 这意味着什么

1. **如果你使用 Shopify，先检查文件是否只是通用代理占位**，再庆祝「我们有 llms.txt」。
2. **品牌地图应列出你真正希望助手优先关注的页面。**
3. **短套话除了勾选完成感之外很少有帮助。**
4. **生成并编辑**——然后重新检查线上 URL。

## 如何改进你的文件

- [llms.txt 生成器](/tools/llms-txt-generator)
- 指南：[llms.txt 说明](/learn/llms-txt-explained)

## 方法说明

- 存在 = `/llms.txt` 返回非 HTML 正文且长于 20 个字符。
- 类别是对正文的启发式关键词 / 结构规则（不是人工编辑打分）。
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

本研究的汇总指标已冻结在产品仓库的 `research/benchmarks-2026/studies/llms-txt-quality-audit/summary.json`。共享抓取池位于 `research/benchmarks-2026/pool/results.jsonl`。我们不公布线索名单或邮箱。引用某个数字时，请写明研究标题、月份（2026 年 12 月），以及该数字旁打印的 **n**。

SEOExpress.ai 上的相关免费工具：[AI 爬虫 robots.txt 检查工具](/tools/robots-checker)、[llms.txt 生成器](/tools/llms-txt-generator) 和 [schema 标记生成器](/tools/schema-generator)。相关 Learn 指南包括 [AI 爬虫与 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 说明](/learn/llms-txt-explained) 和 [schema 标记](/learn/schema-markup-guide)。

## 结论

在本试点的 **200** 个在线 `llms.txt` 文件中，**64.5%** 看起来像 Shopify 代理默认内容，**32.5%** 看起来像品牌地图。请引用类别构成，而不只是「有 / 没有」。
