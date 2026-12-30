---
title: "llms.txt 详解：它能做什么，不能做什么"
description: "llms.txt 是什么、怎么写、到底谁在读它，以及为什么它只该是一个小小的补充，而不是你的主要 GEO 策略。"
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "llms.txt 是一项提议中的约定：在 yourdomain.com/llms.txt 放一个 Markdown 文件，为 AI 工具概括你的网站，并链接到你最好的页面。"
  - "据我们所知，主要的 AI 服务商都没有证实在回答问题时会用到它，Google 也已表示它的搜索不使用这个文件。"
  - "添加它成本很低，而且对确实会读取它的智能体和开发者工具可能有帮助，所以它是个合理的小补充，但并不是影响排名或推荐的手段。"
  - "清晰的页面、结构化数据和允许爬虫访问要重要得多。"
faq:
  - q: "ChatGPT、Gemini 或 Claude 会用 llms.txt 吗？"
    a: "我们没有看到主要服务商证实它们会读取 llms.txt 来选择回答内容，Google 也已表示它的搜索不使用这个文件。不过确实有一些工具、编程助手和智能体会读取它。最新情况请查看各服务商的文档。"
  - q: "llms.txt 和 robots.txt 是一回事吗？"
    a: "不是。robots.txt 告诉爬虫哪些内容可以抓取、哪些不可以。llms.txt 是一份人和机器都能读懂的摘要，指向你最有用的页面。它不屏蔽任何东西，也不允许任何东西。"
  - q: "我应该添加它吗？"
    a: "只要几分钟，也没有坏处，所以有时间的话可以加，但要先把基础做好：页面可抓取、事实清晰、有 Schema 标记、允许 AI 爬虫访问。"
  - q: "llms-full.txt 是什么？"
    a: "一个可选的、篇幅更长的配套文件，把重点页面的全文集中放在一处，供那些喜欢一次读完全部内容的工具使用。"
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "用免费生成器，两分钟就能做出一份干净的 llms.txt，然后再检查你的整个网站。"
  button: "打开 llms.txt 生成器"
  to: "/tools/llms-txt-generator"
translatedFrom: "c35a4bc0570ab969"
---

**llms.txt** 是 Jeremy Howard 在 2024 年 9 月发布的一项提议，详细说明见 llmstxt.org：在网站根目录下放一个简单的 Markdown 文件。它为 AI 工具提供一份简短、干净的摘要，说明你是谁，并链接到最重要的页面，没有菜单、脚本和广告这些杂乱的东西。

## 这个文件长什么样

```markdown
# Blue Door Cafe

> Specialty coffee and brunch in Mong Kok, Hong Kong. Open daily 8am to 6pm.
> Dine-in, takeaway and same-day delivery within Kowloon.

## Menu and prices
- [Drinks](https://bluedoor.example/drinks): espresso, filter and seasonal drinks
- [Brunch](https://bluedoor.example/brunch): all-day brunch menu

## Visit us
- [Location and hours](https://bluedoor.example/visit): address, map, opening hours
- [Delivery](https://bluedoor.example/delivery): areas, fees and cut-off times
```

结构分为四部分：一个标题、放在引用块里的一段摘要、可选的详细说明，然后是几组带简短说明的链接。

## 它有用吗？一份实事求是的评估

| 问题 | 目前已知的情况 |
|---|---|
| 它是官方标准吗？ | 不是。它是一项社区提议。 |
| 主要的 AI 服务商有没有说过会读取它来选择回答内容？ | 据我们所知没有。请查看它们的文档了解最新情况。 |
| Google 的搜索使用它吗？ | Google 已表示不使用。 |
| 有人在用它吗？ | 一些开发者工具、编程助手和智能体框架会抓取它，以便拿到格式干净的文档。 |
| 它会带来坏处吗？ | 只要内容准确、与你的网站一致，可能性非常小。 |
| 值得花这个功夫吗？ | 算是值得，但要排在基本功之后。 |

::callout{type="warning" title="不要夸大它的作用"}
如果有人把 llms.txt 当作在 ChatGPT 里获得排名的办法来兜售，你要多留个心眼。AI 助手是靠搜索和质量信号来选择来源的，详见 [AI 助手如何决定推荐谁](/learn/how-ai-assistants-choose-who-to-recommend)。
::

## llms.txt、robots.txt、sitemap.xml 和 Schema 有什么不同

| 文件或标记 | 用途 | 给谁看 | 效果 |
|---|---|---|---|
| `robots.txt` | 允许或屏蔽抓取 | 所有爬虫 | 由愿意遵守的爬虫执行 |
| `sitemap.xml` | 列出你希望被抓取的 URL | 搜索引擎 | 有助于页面被发现 |
| `llms.txt` | 概括你的网站，并指向重点页面 | 会读取它的 AI 工具 | 可选，大多数服务商尚未证实会使用 |
| Schema（JSON-LD） | 以结构化的形式描述页面上的事实 | 搜索引擎和 AI 系统 | 帮助机器正确读取事实 |

详见 [AI 爬虫与 robots.txt](/learn/ai-crawlers-robots-txt)和 [Schema 标记指南](/learn/schema-markup-guide)。

## 怎样写好一份 llms.txt

::checklist
---
title: "llms.txt 清单"
items:
  - "把商家或网站的名称作为唯一的 # 标题。"
  - "摘要要写成平实的事实：你做什么、在哪里、服务谁。不要写口号。"
  - "只列出最有用的页面，不要把每个页面都列上。"
  - "给每个链接加一句简短的说明，讲清楚里面有什么。"
  - "使用完整的 URL，并确保每个链接都能打开。"
  - "保持内容准确，价格、营业时间或服务有变化时及时更新。"
  - "把它放在根目录，这样通过 yourdomain.com/llms.txt 就能打开。"
---
::

用[免费的 llms.txt 生成器](/tools/llms-txt-generator)，不用手写 Markdown 也能做出一份。

## 在常见平台上放在哪里

| 平台 | 常见做法 |
|---|---|
| WordPress | 用插件在根目录提供一个纯文本文件，或者通过主机的文件管理器上传 |
| Shopify | Shopify 不支持在根目录提供任意文件，所以要用 URL 重定向指向一个托管在别处的文件，或者使用支持此功能的应用 |
| Wix | 用 URL 重定向指向一个托管在别处的文件；如果你的套餐支持，也可以用 Wix 的自定义文件选项 |
| 自建网站 | 把 `llms.txt` 放在网站根目录 |

平台的功能会变，所以请查看你所用平台当前提供的选项。

## llms.txt 与 llms-full.txt 对比

| | llms.txt | llms-full.txt |
|---|---|---|
| **包含什么** | 一段简短的摘要和一份精选的链接列表 | 把重点页面的全文放在一个文件里 |
| **大小** | 小，一两屏的内容 | 可能很大 |
| **最适合** | 所有想要一个干净入口的网站 | 文档站、帮助中心和参考资料类网站 |
| **风险** | 低 | 内容重复；必须与网站保持同步 |
| **对小型企业的结论** | 做好基础之后值得添加 | 通常没有必要 |

## 该不该加？一张快速决策表

| 你的情况 | 要加 llms.txt 吗？ | 原因 |
|---|---|---|
| AI 爬虫被屏蔽了，而你还没发现 | **先不要**。先解决访问问题 | 谁都访问不到的文件毫无用处 |
| 页面上的事实单薄或前后不一致 | **先不要**。先把页面改好 | llms.txt 只能指向已有的内容 |
| 基础扎实的本地商家或小型企业 | **要，作为低成本的补充** | 10 分钟的工作量，几乎没有坏处 |
| 文档、开发者或软件类网站 | **要** | 开发者工具是目前已知的主要读者 |
| 有数千个页面的大型网站 | **要，但要精选** | 突出最重要的 10 到 30 个页面 |

## llms.txt 常见的出错之处

这是我们编辑团队的排序，列出会让这个文件毫无用处或产生误导的错误。

::ranking-table
---
title: "llms.txt 的错误（编辑评估）"
scoreLabel: "危害"
headers: ["为什么重要", "容易修复吗？"]
rows:
  - name: "链接指向被屏蔽、打不开或被重定向的页面"
    score: 90
    cells: ["把工具引进死胡同", "容易"]
  - name: "事实与你的网站不一致"
    score: 86
    cells: ["造成来源之间相互矛盾", "容易"]
  - name: "把每个页面都列上，而不是只列重要的"
    score: 70
    cells: ["淹没了真正重要的内容", "容易"]
  - name: "写营销口号，而不是平实的事实"
    score: 64
    cells: ["没有任何值得引述的内容", "容易"]
  - name: "从不更新"
    score: 62
    cells: ["过时的价格和营业时间一直挂在网上", "需要设个提醒"]
  - name: "放在子文件夹里，而不是根目录"
    score: 55
    cells: ["工具不会去那里找", "容易"]
---
::

## 测试你的文件

::process-steps
---
title: "三步测试"
items:
  - title: "在浏览器里打开它"
    body: "访问 yourdomain.com/llms.txt，你应该看到纯文本，而不是一个网页或报错。"
  - title: "逐个点击每个链接"
    body: "每个链接都应该以正常的响应打开正确的页面，而不是一连串重定向或登录页面。"
  - title: "和你的网站对照"
    body: "检查价格、营业时间和地址是否与线上页面一致，并用检查工具确认这个文件能被找到。"
---
::

## 优先顺序：在做 llms.txt 之前先做什么

1. 确保 AI 搜索爬虫能访问你的页面（[指南](/learn/ai-crawlers-robots-txt)）。
2. 把关键事实用清晰的文字写在页面上。
3. 添加 [Schema 标记](/learn/schema-markup-guide)。
4. 在其他可信网站上获得一致的提及。
5. 然后再添加 llms.txt。

## 下一步

用[免费生成器](/tools/llms-txt-generator)创建文件并上传，再用 [AI 爬虫检查工具](/tools/robots-checker)确认它能打开，这个工具还会告诉你有没有找到 llms.txt。llms.txt 只是其中一小部分：[免费网站检查](/free-check)会展示 Google 和 AI 助手在你的网站上找到的一切。
