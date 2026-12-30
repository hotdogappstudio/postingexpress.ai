---
title: "GPTBot 与 OAI-SearchBot：网站多常把训练与搜索搞混"
description: "试点（n=500）：3% 屏蔽了 GPTBot，同时仍允许 OAI-SearchBot。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "3% 屏蔽了 GPTBot，同时仍允许 OAI-SearchBot（n=500）。"
  - "1.8% 屏蔽了 OAI-SearchBot。"
  - "退出 GPTBot 并不等于从 ChatGPT 搜索中隐藏。"
  - "模板式「屏蔽 AI」名单常常忽略这一区分。"
faq:
  - q: "屏蔽 GPTBot 会让我从 ChatGPT 搜索中消失吗？"
    a: "单靠这一点不会。OpenAI 文档写明 OAI-SearchBot 用于 ChatGPT 搜索，GPTBot 用于训练。"
  - q: "那 ChatGPT-User 呢？"
    a: "当有人让 ChatGPT 打开某个页面时会用到该标识。我们在表中单独报告。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "查看你的域名上 GPTBot 与 OAI-SearchBot 的判定。"
  button: "打开免费 robots.txt 检查工具"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "d837fdb30de67550"
translatedFromCard: "33e31839d1716c7e"
---

OpenAI 文档写明 **GPTBot** 用于训练 / 模型数据收集，**OAI-SearchBot** 用于在 ChatGPT 搜索中寻找可引用页面。运营者仍常在 robots.txt 里把两者搞混。我们测量了这一区分在混合抓取的在线网站中出现的频率。

::stat-row
---
items:
  - value: "3%"
    label: "屏蔽了 GPTBot 同时仍允许 OAI-SearchBot 的占比。"
    source: "SEOExpress.ai GPTBot 与 OAI-SearchBot 试点，2026 年 12 月（n=500）"
  - value: "1.8%"
    label: "屏蔽了 OAI-SearchBot（ChatGPT 搜索爬虫）的占比。"
    source: "SEOExpress.ai GPTBot 与 OAI-SearchBot 试点，2026 年 12 月（n=500）"
  - value: "4.8%"
    label: "屏蔽了 GPTBot（训练爬虫）的占比。"
    source: "SEOExpress.ai GPTBot 与 OAI-SearchBot 试点，2026 年 12 月（n=500）"
---
::

## 结果（n=500）

| 模式 | 占比 |
|---|---:|
| 两者皆允许 | 95.2% |
| 屏蔽 GPTBot，允许 OAI-SearchBot | 3% |
| 屏蔽 OAI-SearchBot，允许 GPTBot | 0% |
| 两者皆屏蔽 | 1.8% |
| 屏蔽 ChatGPT-User | 2.2% |

::bar-chart
---
title: "OpenAI 爬虫模式"
unit: "%"
max: 100
items:
  - label: "两者皆允许"
    value: 95.2
  - label: "仅屏蔽 GPTBot"
    value: 3
  - label: "仅屏蔽 OAI-SearchBot"
    value: 0
  - label: "两者皆屏蔽"
    value: 1.8
source: "SEOExpress.ai GPTBot 与 OAI-SearchBot 试点，2026 年 12 月（n=500）"
---
::

## 这意味着什么

1. **仅屏蔽 GPTBot 并不意味着你退出了 ChatGPT 搜索。**
2. **如果你希望能在 ChatGPT 搜索中被找到，请关注 OAI-SearchBot**，而不只是 GPTBot。
3. **ChatGPT-User** 是第三个标识——有人让 ChatGPT 打开页面时的抓取。
4. **复制粘贴「屏蔽所有 AI」名单**常常抹掉这些区分。

## 如何检查

- [AI 爬虫 robots.txt 检查工具](/tools/robots-checker) — GPTBot、OAI-SearchBot、ChatGPT-User 等
- 指南：[该允许哪些 AI 爬虫](/learn/ai-crawlers-robots-txt)

## 方法说明

- 来自电商、出版商与精选名单的混合池，最多 500 个在线网站。
- 首页路径的 robots.txt 判定，逻辑与我们的免费检查工具相同。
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

本研究的汇总指标已冻结在产品仓库的 `research/benchmarks-2026/studies/gptbot-vs-oai-searchbot/summary.json`。共享抓取池位于 `research/benchmarks-2026/pool/results.jsonl`。我们不公布线索名单或邮箱。引用某个数字时，请写明研究标题、月份（2026 年 12 月），以及该数字旁打印的 **n**。

SEOExpress.ai 上的相关免费工具：[AI 爬虫 robots.txt 检查工具](/tools/robots-checker)、[llms.txt 生成器](/tools/llms-txt-generator) 和 [schema 标记生成器](/tools/schema-generator)。相关 Learn 指南包括 [AI 爬虫与 robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt 说明](/learn/llms-txt-explained) 和 [schema 标记](/learn/schema-markup-guide)。

## 结论

在这项 **n=500** 的试点中，**3%** 屏蔽了训练（GPTBot），同时仍开放 ChatGPT 搜索（OAI-SearchBot）——这与 OpenAI 文档中的区分一致。解释差异时请引用该表。
