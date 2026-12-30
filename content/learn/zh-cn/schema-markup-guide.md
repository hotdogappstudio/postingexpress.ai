---
title: "Schema 标记指南：给 Google 和 AI 看的结构化数据"
description: "什么是 Schema 标记（JSON-LD），企业、产品、常见问题或文章该用哪种类型，可直接复制粘贴的示例，以及如何测试。"
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:5", "platform:4"]
takeaways:
  - "Schema 标记是一段代码，用一套通用词汇（schema.org）说明网页上的事实，让机器不必去猜。"
  - "JSON-LD 是 Google 推荐的格式。你把它粘贴到网页里，网页的外观不会有任何变化。"
  - "先从 Organization 或 LocalBusiness 开始，再做 Product、Article 和 BreadcrumbList。只标记网页上看得见的内容。"
  - "Schema 并不保证你能获得富媒体搜索结果或被 AI 提及。对 FAQ、HowTo 等部分类型，Google 现在只在有限的情况下才展示。"
faq:
  - q: "添加 Schema 需要找开发人员吗？"
    a: "不一定。你可以用我们的免费 Schema 生成器生成代码，再粘贴到网页里，或者粘贴到你所用平台的自定义代码栏中。WordPress 上的 SEO 插件和 Shopify 上的应用也能帮你添加。"
  - q: "Schema 能提升排名吗？"
    a: "Google 说过，结构化数据不是直接的排名因素，但它能帮助 Google 理解网页，并让你有资格获得富媒体搜索结果。它也让 AI 系统读到更清晰的事实。"
  - q: "网页上没有的内容，可以加 Schema 吗？"
    a: "不可以。Google 的指南要求标记与可见内容一致。标记隐藏的或虚假的信息，可能招致人工处置措施。"
  - q: "本地商家最适合用哪种类型？"
    a: "使用 LocalBusiness，或者 Restaurant、Dentist、Store 这类更具体的子类型，并填上地址、电话、营业时间和你的网站。"
  - q: "怎样测试 Schema？"
    a: "用 Google 的 Rich Results Test 检查是否有资格获得富媒体搜索结果，用 validator.schema.org 上的 Schema Markup Validator 检查通用语法。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "what-is-seo"]
cta:
  text: "不确定你的哪些网页缺少 Schema？免费检查一下你的网站。"
  button: "免费检查我的网站"
translatedFrom: "833ef0b54e9a8263"
---

**Schema 标记**也叫结构化数据，是一小段代码，用搜索引擎和 AI 系统通用的一套词汇，说明网页上的事实（你是谁、卖什么、营业时间、价格、你回答了哪些问题）。这套词汇叫 schema.org，推荐使用的格式是 **JSON-LD**。

没有 Schema，机器只能从你的文字里推断“周一至周五 9 点至 6 点营业”说的是营业时间。有了 Schema，你就直接把这一点告诉它。

## 为什么它对 SEO 和 GEO 很重要

| 好处 | Schema 如何起作用 |
|---|---|
| **便于理解** | 搜索引擎和 AI 系统不用猜，就能读懂你的事实 |
| **富媒体搜索结果** | 某些类型能让你的搜索结果有资格获得增强展示，比如显示产品价格和评分 |
| **实体清晰** | 把你的各个网页关联到同一家企业或同一个人，有助于获得 AI 推荐 |
| **一致性** | 为名称、地址、电话和 URL 提供一个清晰、结构化的唯一可信来源 |

Schema 不是魔法。Google 说过，结构化数据不是直接的排名因素，也没有哪种标记能保证你获得富媒体搜索结果或被 AI 提及。

## 它长什么样

这是一家本地商家的 JSON-LD。它放在网页的 script 标签里，访客看不到。

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "CafeOrCoffeeShop",
  "name": "Blue Door Cafe",
  "url": "https://bluedoor.example",
  "telephone": "+852 1234 5678",
  "priceRange": "$$",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "12 Example Street",
    "addressLocality": "Mong Kok",
    "addressRegion": "Kowloon",
    "addressCountry": "HK"
  },
  "openingHours": ["Mo-Su 08:00-18:00"]
}
</script>
```

你不用写代码，就能用[免费 Schema 生成器](/tools/schema-generator)创建它。

## 该用哪种类型

| 你的网页 | Schema 类型 | 关键属性 |
|---|---|---|
| 整个公司 | `Organization` | 名称、URL、Logo、联系方式、社交账号 |
| 本地商家 | `LocalBusiness` 或其子类型 | 地址、电话、营业时间、价格区间 |
| 产品页 | `Product` + `Offer` | 名称、图片、品牌、价格、货币、库存状态、评价 |
| 博客文章或指南 | `Article`（或 `BlogPosting`） | 标题、作者、datePublished（发布日期）、dateModified（修改日期）、图片 |
| 含问答的网页 | `FAQPage` | 问题和被采纳的回答 |
| 导航路径 | `BreadcrumbList` | 每一级的位置、名称和 URL |
| 人物（作者） | `Person` | 姓名、职位、个人主页链接 |
| 活动 | `Event` | 名称、开始日期、地点、售票信息 |
| 食谱、课程、视频 | `Recipe`、`Course`、`VideoObject` | 各类型特有的详细信息 |

## 编写 Schema 的三种方式

| 格式 | 这是什么 | 我们的看法 |
|---|---|---|
| **JSON-LD** | 一个独立的脚本块，与网页布局分开 | Google 推荐；最容易编写、测试和维护 |
| **Microdata** | 加在可见 HTML 标签里的属性 | 能用，但和页面设计缠在一起，不好维护 |
| **RDFa** | 另一种基于属性的格式 | 对小网站来说，很少是合适的选择 |

## 先加哪种 Schema？面向小型企业的优先级排序

从最上面开始，直到没有适用的网页为止。分数是我们编辑对各类型在典型小型企业网站上价值大小的评估。

::ranking-table
---
title: "值得优先添加的 Schema 类型（编辑评估）"
scoreLabel: "优先级"
headers: ["最适合", "工作量", "主要好处"]
rows:
  - name: "LocalBusiness（或更具体的子类型）"
    score: 94
    cells: ["商店、诊所、餐厅、服务类商家", "低", "为搜索和 AI 提供清晰的名称、地址、电话和营业时间"]
  - name: "Organization"
    score: 88
    cells: ["所有企业", "低", "一个清晰的身份：名称、Logo、社交账号"]
  - name: "Product 搭配 Offer"
    score: 84
    cells: ["网店", "中", "机器可读的价格、库存状态和评分"]
  - name: "BreadcrumbList"
    score: 70
    cells: ["有多个层级的网站", "低", "搜索结果中显示的路径更清晰"]
  - name: "Article"
    score: 64
    cells: ["博客和指南", "低", "明确标出作者和日期"]
  - name: "FAQPage"
    score: 58
    cells: ["有真实问答内容的网页", "低", "向机器说明问答内容（富媒体搜索结果受限）"]
  - name: "Person（作者）"
    score: 52
    cells: ["由专家主笔的内容", "低", "有助于建立信任、明确实体"]
note: "对 AI 回答的好处说得通，但没有任何一家服务商证实过。对搜索的价值，取决于 Google 目前对富媒体搜索结果的支持情况。"
---
::

## 一个产品示例

网店可以这样描述一件产品。每个值都必须和访客在网页上看到的一致。

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Handmade ceramic mug, 350 ml",
  "image": "https://shop.example/images/mug.jpg",
  "brand": { "@type": "Brand", "name": "Example Studio" },
  "offers": {
    "@type": "Offer",
    "price": "180.00",
    "priceCurrency": "HKD",
    "availability": "https://schema.org/InStock",
    "url": "https://shop.example/products/ceramic-mug"
  }
}
</script>
```

## 按网页类型，该写进哪些内容

| 网页类型 | 必须包含 | 有就写上 | 不属实就别写 |
|---|---|---|---|
| **首页** | Organization 的名称、URL、Logo | 社交账号链接、联系方式 | 你无法展示的奖项和评分 |
| **联系页或门店位置页** | LocalBusiness 的名称、地址、电话 | 营业时间、价格区间、地图链接 | 你实际并不覆盖的服务区域 |
| **产品页** | Product 的名称、图片，Offer 的价格和货币 | 品牌、SKU、库存状态、评价 | 网页上看不到的评价评分 |
| **指南或博客文章** | Article 的标题、日期、作者 | 图片、发布方 | 并没有参与撰写的作者 |
| **常见问题板块** | 与页面显示完全一致的问题和答案文字 | 指向该页面板块的链接 | 访客看不到的问题 |

## Google 现在还展示哪些

Google 会调整它展示哪些富媒体搜索结果。两个常见的例子：

| 类型 | 现状（请查阅 Google 最新文档） |
|---|---|
| FAQ 富媒体搜索结果 | 自 2023 年 8 月起，只对知名、权威的政府和健康类网站展示 |
| HowTo 富媒体搜索结果 | 已于 2023 年 9 月从 Google 搜索中移除 |
| 产品（Product）、评价摘要（Review snippet）、面包屑导航（Breadcrumb）、文章（Article） | 多数情况下仍然支持 |

即使富媒体搜索结果不展示，正确的标记仍然在向机器说明你的内容；网页上看得见的常见问题和步骤，对读者、对读取网页的 AI 系统也依然有用。

## 写好标记的七条规则

::checklist
---
title: "Schema 规则"
items:
  - "只标记访客在该网页上看得见的内容。"
  - "使用最贴切的具体类型（用 Dentist，而不是 LocalBusiness）。"
  - "填好该类型的必填属性和推荐属性；不知道的就留空，不要猜。"
  - "各项值要与网页以及你在其他平台上登记的信息完全一致（名称、地址、电话、价格）。"
  - "使用绝对 URL 和 ISO 格式的日期（2026-12-08）。"
  - "价格、营业时间或库存有变化时，及时更新。"
  - "发布前后都要验证。"
---
::

## 常见错误

| 错误 | 为什么是个问题 | 解决办法 |
|---|---|---|
| 标记网页上没有的内容 | 违反指南；有招致人工处置措施的风险 | 只描述可见的内容 |
| 虚假的或自己写的评价评分 | 有误导性，而且违反指南 | 只使用真实、可见的评价 |
| 价格或营业时间对不上 | 让机器和顾客都糊涂 | 用与网页相同的数据生成 Schema |
| 重复、互相冲突的代码块 | 插件和主题可能都会添加 Schema | 每种类型只保留一个来源；检查网页源代码 |
| JSON 无效（漏了逗号或引号） | 整个代码块都会被忽略 | 用 Schema Markup Validator 验证 |

## 怎样添加

| 平台 | 可选做法 |
|---|---|
| 任何网站 | 把脚本块粘贴到网页的 head 或 body 中，或粘贴到“自定义代码”栏 |
| WordPress | 使用 Yoast SEO 或 Rank Math 这类 SEO 插件，或者用来添加页眉页脚代码的插件 |
| Shopify | 很多主题自带产品 Schema；想加更多，可以编辑主题或使用应用 |
| Wix | 使用 SEO 工具中的结构化数据选项或自定义代码，具体取决于套餐 |

## 怎样测试

::process-steps
---
title: "三步完成测试"
items:
  - title: "Rich Results Test"
    body: "把你的网页 URL 或代码粘贴到 Google 的 Rich Results Test 中，看看它有资格获得哪些富媒体搜索结果，以及有没有错误。"
  - title: "Schema Markup Validator"
    body: "validator.schema.org 可以检查任何 Schema 类型的语法和词汇，不限于 Google 支持的那些。"
  - title: "Search Console"
    body: "Google 抓取你的网页之后，Enhancements（增强功能）报告会显示整个网站的错误和警告。"
---
::

## Schema 与 AI 回答：哪些我们知道，哪些不知道

常有人把 Schema 标记说成进入 AI 回答的捷径。实际情况没那么神，在投入时间之前，最好先弄清楚。

**确凿无疑的**：结构化数据让网页上的事实对任何读取它的机器都毫无歧义。搜索引擎可以确认某个数字是价格，某个时间是营业时间。这样，你的信息显示在地图、富媒体搜索结果和知识面板中时，出错就会更少，而 AI 产品常常会参考这些地方的信息。

**说得通但未经证实的**：AI 助手首先读的是网页文字，也没有任何一家服务商公开说过，结构化数据能提高在回答中被点名的概率。添加它的理由在于：清晰、一致的事实更容易被提取，也更容易与其他来源相互核对。把它当作一项成本不高的投入，而不是单靠它就能撬动结果的杠杆。

**不属实的**：标记不能让一个薄弱的网页获得排名，不能添加网页上没有的事实，编造的评分还可能招致惩罚。如果可见的网页内容单薄或自相矛盾，再完美的 Schema 也救不了它。

实用的结论是：先把网页文字写清楚，再添加 Schema 来印证它，让两者说的是同一件事。我们的免费生成器可以生成最常用的代码块，我们的网站检查会标出缺少这些代码块的网页。

## 适合小网站的五步做法

1. **列出你的网页类型**。大多数小网站都有一个首页、一个联系页或门店位置页、几个服务页或产品页，以及几篇指南。
2. **为每种网页类型匹配一种 Schema 类型**，参照上面的表格，从优先级最高的几行开始。
3. **生成代码**，可以用[免费 Schema 生成器](/tools/schema-generator)，也可以让你的 SEO 插件或主题来生成。每一栏都按网页本身的内容填写，这样各项值才对得上。
4. **用两种方式测试**。用 Rich Results Test 检查 Google 的功能，用 Schema Markup Validator 检查通用语法。先修复错误，再处理与你有关的警告。
5. **在日历里设个提醒**。价格、营业时间和库存一有变化就检查一遍，每个季度再做一次全面检查。

## 下一步

先用[免费 Schema 生成器](/tools/schema-generator)生成你的第一个代码块，再读一读 [AI 助手如何决定推荐谁](/learn/how-ai-assistants-choose-who-to-recommend)，看看结构化的事实在其中起什么作用。不确定你的哪些网页缺少 Schema？[免费网站检查](/free-check)会查看你的整个网站，然后告诉你。
