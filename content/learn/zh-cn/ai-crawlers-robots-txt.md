---
title: "AI 爬虫与 robots.txt：哪些爬虫该允许，哪些该屏蔽"
description: "一张参考表，列出 GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot、Google-Extended 等爬虫各自的用途，并附上可直接复制的 robots.txt 规则。"
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "AI 公司会用不同的爬虫做不同的事：寻找可在回答中引用的来源、应用户要求抓取某个网页，以及收集数据来训练模型。每一种你都可以单独允许或屏蔽。"
  - "如果你想被推荐，就不要屏蔽回答和搜索类爬虫（例如 OAI-SearchBot、Claude-SearchBot、PerplexityBot），也不要屏蔽普通的搜索爬虫（Googlebot、Bingbot）。"
  - "要不要屏蔽 GPTBot、ClaudeBot 或 Google-Extended 这类训练爬虫，是另一个单独的决定；屏蔽它们本身并不会让你从 AI 回答或 Google 搜索中消失。"
  - "robots.txt 是一种请求，而不是一把锁。用免费的检查工具核实结果，同时别忘了检查防火墙或 CDN。"
faq:
  - q: "如果我屏蔽 GPTBot，ChatGPT 就不再推荐我了吗？"
    a: "OpenAI 表示，它的各项爬虫设置相互独立。GPTBot 与训练数据有关，而 OAI-SearchBot 用于让网站出现在 ChatGPT 搜索中。只屏蔽 GPTBot，应该不会让你从搜索类回答中消失，但请以 OpenAI 当前的文档为准。"
  - q: "屏蔽 Google-Extended 会影响我的 Google 排名吗？"
    a: "不会。按 Google 的说明，Google-Extended 用来控制内容是否用于 Gemini 和某些 AI 用途。Google 搜索和 AI Overviews 依靠的是 Googlebot。"
  - q: "所有爬虫都会遵守 robots.txt 吗？"
    a: "正规的爬虫会遵守，但遵守与否全凭自愿。由用户触发的抓取程序（也就是有人让 AI 助手打开某个网页时），有些运营方可能会另行对待。如果需要强制执行，请使用防火墙或服务器规则。"
  - q: "robots.txt 应该放在哪里？"
    a: "放在域名的根目录下，也就是 https://yourdomain.com/robots.txt 这个地址。每个子域名都需要有自己的文件。"
  - q: "怎么测试？"
    a: "使用我们免费的 AI 爬虫 robots.txt 检查工具，它会按标准的 robots.txt 规则读取你的文件，并显示每个爬虫的状态。"
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "不确定你的 robots.txt 允许了什么？用免费的 AI 爬虫检查工具，几秒钟就能查清楚。"
  button: "打开免费检查工具"
  to: "/tools/robots-checker"
translatedFrom: "5f1c354260ff169d"
---

**robots.txt** 是放在网站根目录下的一个纯文本文件，它告诉爬虫可以抓取网站的哪些部分。对 AI 可见度来说，它有了一层新的重要性：有些 AI 爬虫负责寻找可在回答中引用的来源，如果你屏蔽了它们，被点名的可能性就会大大降低。

::callout{type="tip" title="先检查你自己的"}
用[免费的 AI 爬虫 robots.txt 检查工具](/tools/robots-checker)看看下面这些爬虫里，哪些现在能访问你的首页。
::

## AI 爬虫做的三种工作

| 工作 | 会发生什么 | 屏蔽它意味着 |
|---|---|---|
| **搜索和回答** | 爬虫把网页收录进索引，AI 助手才能找到并引用它们 | 你在该 AI 助手的回答中被引用的可能性会大大降低 |
| **应用户要求抓取** | 有人让 AI 助手打开某个网页，抓取程序就会去访问它 | 被要求时，AI 助手可能读不了你的页面 |
| **训练** | 收集内容，用来构建或改进模型 | 你的内容不会被用于训练（就遵守规则的爬虫而言） |

## AI 爬虫和搜索爬虫参考表

表中的名称和行为，均以撰写本文时各运营方的文档为准。它们会变，所以在依赖这些信息之前，请先到运营方的页面上确认。

| User-agent 标识 | 运营方 | 工作 | 如果你的目标是被推荐 |
|---|---|---|---|
| `Googlebot` | Google | 搜索抓取，也是 AI Overviews 的来源 | 允许 |
| `Bingbot` | Microsoft | Bing 搜索，为 Copilot 提供数据 | 允许 |
| `OAI-SearchBot` | OpenAI | 让网站出现在 ChatGPT 搜索中 | 允许 |
| `ChatGPT-User` | OpenAI | 在 ChatGPT 用户提出要求时抓取网页 | 允许 |
| `GPTBot` | OpenAI | 收集训练数据 | 由你决定 |
| `Claude-SearchBot` | Anthropic | 改进 Claude 的搜索结果 | 允许 |
| `Claude-User` | Anthropic | 在 Claude 用户提出要求时抓取网页 | 允许 |
| `ClaudeBot` | Anthropic | 收集训练数据 | 由你决定 |
| `PerplexityBot` | Perplexity | 收录 Perplexity 可以引用的网页 | 允许 |
| `Perplexity-User` | Perplexity | 在用户提出要求时抓取网页 | 允许 |
| `Google-Extended` | Google | 控制标识：内容是否用于 Gemini 和某些 AI 用途 | 由你决定（不影响搜索） |
| `Applebot-Extended` | Apple | 控制标识：内容是否用于 Apple 的 AI 模型 | 由你决定 |
| `CCBot` | Common Crawl | 被广泛用于模型训练的公开网页数据集 | 由你决定 |
| `Meta-ExternalAgent` | Meta | 为 Meta 的 AI 模型收集内容 | 由你决定 |
| `Bytespider` | 字节跳动 | 为字节跳动的 AI 产品收集内容 | 由你决定 |
| `Amazonbot` | Amazon | Alexa 和 Amazon 的 AI 回答 | 相关的话就允许 |

## 三种常见目标的规则，复制粘贴就能用

### 目标 1：处处可见（同时允许训练）

完全没有 robots.txt 时，效果也是这样。私密区域要继续屏蔽。

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### 目标 2：能在 AI 回答中被引用，但不参与模型训练

```text
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

搜索和回答类爬虫（OAI-SearchBot、ChatGPT-User、Claude-SearchBot、PerplexityBot 等）没有被点名，所以它们遵循 `*` 的规则，可以读取你的公开页面。

### 目标 3：屏蔽所有 AI 爬虫

只有当你不希望任何 AI 产品使用或引用你的内容，并且接受自己很可能不会被推荐时，才选这一项。

```text
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: CCBot
Disallow: /
```

## 哪种选择适合你的生意？

| 商家类型 | 常见选择 | 原因 |
|---|---|---|
| 本地商家、商店、餐厅、诊所 | 目标 1 或 2 | 你希望被找到、被推荐 |
| 网店 | 目标 1 或 2 | AI 回答里出现的产品信息能带来买家 |
| 有付费内容的出版方 | 目标 2 或 3 | 保护内容的价值；权衡可见度上的代价 |
| 私密网站或仅限会员的网站 | 目标 3，再加上登录 | 让内容不进入公开索引 |

## robots.txt 背后的数字

Google 在文档中写明了它读取这个文件时的确切限制。其他爬虫可能有所不同，但以这些为基准比较稳妥。

::stat-row
---
items:
  - value: "500 KiB"
    label: "Google 读取 robots.txt 的大小上限。超出部分的规则会被忽略。"
    source: "Google Search Central，robots.txt 规范"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24 小时"
    label: "Google 一般会把你的 robots.txt 缓存这么久，所以改动最长可能要一天才会被发现。"
    source: "Google Search Central，robots.txt 规范"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50,000 个 URL"
    label: "每个站点地图（Sitemap）文件的上限（或未压缩时 50 MB）。大型网站会使用多个站点地图。"
    source: "Google Search Central，创建站点地图"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## robots.txt 缺失或出错时会怎样

这个文件是怎么返回的，和它里面写了什么同样重要。下面是 Google 对每种响应的处理方式；其他爬虫各不相同，所以请测试你在意的那些。

| 你的服务器对 /robots.txt 返回什么 | Google 怎么做 | 对你的风险 |
|---|---|---|
| **200 并带有规则** | 遵循这些规则 | 规则正确就没有风险 |
| **404 或其他 4xx（429 除外）** | 视为没有这个文件：不设任何限制 | 所有内容都可以被抓取，包括私密区域 |
| **重定向**（最多 5 次跳转） | 会跟随跳转；超过之后按 404 处理 | 重定向循环会让你的规则悄悄失效 |
| **5xx 或 429** | 暂停抓取最长 12 小时，之后使用最后一份正常的副本，最长 30 天 | 服务器出故障可能让整个网站的抓取停摆 |
| **超时或 DNS 错误** | 一般会停止抓取，直到问题修复 | 抓取和 AI 引用都会停止 |

## 在常见平台上去哪里修改

菜单会变，所以请到所用平台的帮助页面里查找当前的名称。

| 平台 | robots.txt 通常在哪里 | 常见的坑 |
|---|---|---|
| **WordPress** | 通过 SEO 插件编辑的虚拟文件，或网站根目录下的真实文件 | 开着某项安全或隐私设置，让爬虫不要抓取整个网站 |
| **Shopify** | 自动生成的文件，可以用模板自定义 | 以为不能编辑，或者编辑时弄坏了默认规则 |
| **Wix** | 可在控制台的 SEO 工具区域里编辑 | 忘了关掉测试环境设置或“hide from search”（对搜索引擎隐藏）设置 |
| **Squarespace** | 自动生成，可编辑的范围有限 | 误用了全站的搜索可见性开关 |
| **自建网站或自行托管** | 网站根目录下的一个文本文件 | 把它上传到了子文件夹，而爬虫不会去那里找 |
| **Cloudflare 或其他 CDN** | 不在 robots.txt 里，而在爬虫或 AI 爬虫的相关设置里 | 一键屏蔽 AI 爬虫的功能，会盖过 robots.txt 允许的内容 |

## 按危害大小排列的错误

这是我们编辑团队的排序：对一家想被找到的商家来说，每种错误的代价有多大。

::ranking-table
---
title: "robots.txt 和爬虫方面的错误（编辑评估）"
scoreLabel: "危害"
headers: ["常见程度", "是否容易发现"]
rows:
  - name: "开发或测试阶段遗留下来的全站 Disallow: /"
    score: 98
    cells: ["常见", "用检查工具很容易"]
  - name: "CDN 或防火墙屏蔽了 AI 爬虫和未知爬虫"
    score: 90
    cells: ["常见", "难：在 robots.txt 里看不出来"]
  - name: "本想屏蔽训练，却屏蔽了搜索爬虫（OAI-SearchBot、PerplexityBot）"
    score: 84
    cells: ["常见", "用检查工具很容易"]
  - name: "/robots.txt 出现服务器错误或重定向循环"
    score: 78
    cells: ["偶尔", "中等"]
  - name: "规则写到了别的子域名的文件里"
    score: 62
    cells: ["偶尔", "中等"]
  - name: "文件超过 500 KiB，靠后的规则被忽略"
    score: 40
    cells: ["少见", "中等"]
---
::

## 容易让人栽跟头的规则

1. **每个 user-agent 只对应一组规则**。爬虫会遵循点了它名字的、最具体的那一组。如果 `GPTBot` 有自己的一组规则，`*` 的规则就不再适用于它。
2. **规则的先后顺序不起决定作用**。匹配到的规则里，最长的那条优先；长度相同时，`Allow` 优先。
3. **空的 `Disallow:` 表示允许一切**。`Disallow: /` 则屏蔽一切。
4. **每个子域名都需要自己的文件**。`shop.yourdomain.com/robots.txt` 是另一个单独的文件。
5. **不要靠 robots.txt 来保障安全**。被 robots.txt 屏蔽的页面，仍然可能被别人链接、被人看到。
6. **robots.txt 阻止的是抓取，不是收录**。想让某个页面不出现在搜索结果里，要在爬虫能访问到的页面上使用 `noindex` 规则。

## 爬虫被拦住的另一个地方：你的防火墙或 CDN

很多网站并没有在 robots.txt 里写规则，却照样屏蔽了 AI 爬虫。安全插件、Web 应用防火墙和 CDN 都可能对未知爬虫发起验证或直接拒绝，有些 CDN 还提供一键屏蔽 AI 爬虫的功能，新网站可能默认就是开启的。如果检查工具显示“已允许”，但 AI 助手还是读不了你的页面，请检查：

- CDN 或防火墙里针对爬虫或 AI 爬虫的设置。
- 带有爬虫防护功能的 WordPress 安全插件。
- 主机层面的访问频率限制或按国家屏蔽。

## 确认是否生效

::process-steps
---
title: "四步检查"
items:
  - title: "打开你的 robots.txt"
    body: "在浏览器里访问 https://yourdomain.com/robots.txt 并读一读。如果看到的是一个 HTML 页面，说明这个文件不存在。"
  - title: "运行检查工具"
    body: "用免费的 AI 爬虫检查工具，查看每个爬虫访问你首页的状态。"
  - title: "查看服务器日志"
    body: "在日志里查找这些爬虫的名字，确认它们确实来访，并且得到了正常的响应。"
  - title: "测试一个 AI 助手"
    body: "请一个带搜索功能的 AI 助手总结你网站上的某个页面，看它能不能读到。"
---
::

## 下一步

想了解大家常问的另一个文件，请读 [llms.txt 详解](/learn/llms-txt-explained)；想了解全局，请读 [AI 助手如何决定推荐谁](/learn/how-ai-assistants-choose-who-to-recommend)。这个检查工具只读取一个文件。[免费网站检查](/free-check)也会显示哪些 AI 爬虫能读取你的网站，以及网站的其他技术问题。
