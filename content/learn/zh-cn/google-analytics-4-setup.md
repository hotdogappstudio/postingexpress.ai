---
title: "Google Analytics 4 设置教程：一步一步教你做"
description: "创建 Google Analytics 4 媒体资源，把你的网站添加为数据流，在 Shopify、Wix 或 WordPress 上安装跟踪代码，再检查访问量有没有被统计到。"
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 7
paths: ["platform:7"]
takeaways:
  - "Google Analytics 4（GA4）是 Google 的免费工具，它统计你网站的每一次访问，并告诉你每次访问来自哪里。"
  - "一共 4 步：创建媒体资源、把你的网站添加为网站数据流、安装 Google 代码，再查看“实时”报告。"
  - "Analytics 只从安装代码的那一天开始统计访问，之前的数据一概看不到，所以越早设置越好。"
  - "创建数据流时，网址一定要输入得分毫不差：PostingExpress.ai 就是靠这个网址找到你的媒体资源的。"
faq:
  - q: "Google Analytics 4 是免费的吗？"
    a: "是的。标准版是免费的，对小型企业来说完全够用。"
  - q: "Search Console 和 Analytics 有什么区别？"
    a: "Search Console 显示的是点击之前在 Google 上发生的事：你的网站出现在了哪些搜索中。Analytics 显示的是点击之后的事：每一次访问，不管来自 Google、社交媒体、AI 助手、电子邮件还是其他任何地方。"
  - q: "什么是衡量 ID（Measurement ID）？"
    a: "它是你的网站数据流的编号，以 G- 开头。把它粘贴到 Shopify、Wix 或 WordPress 插件里，它们就会把访问数据发送到你的媒体资源。"
  - q: "多久能看到访问数据？"
    a: "Google 表示，数据收集最长可能需要 30 分钟才开始。“实时”报告几分钟内就会显示访问，完整的报告则可能需要 24 到 48 小时。"
  - q: "能看到安装代码之前的访问吗？"
    a: "不能。Analytics 从安装代码的那一天才开始统计。"
  - q: "PostingExpress.ai 会用我的 Analytics 做什么？"
    a: "它只读取你的数据：访问量、访问来源，以及有多少访问来自 ChatGPT、Perplexity 等 AI 助手。它绝不会改动你 Analytics 里的任何东西。"
related: ["google-search-console-setup", "measure-ai-visibility", "what-is-seo", "seo-vs-geo"]
cta:
  text: "想知道 Google 和 AI 助手现在是怎么看你的网站的？粘贴你的链接，免费检查一次。"
  button: "免费检查我的网站"
translatedFrom: "d16e692037b40dd3"
---

**Google Analytics 4**（简称 GA4）是 Google 的免费工具，它统计你网站的访问，并告诉你每次访问来自哪里：Google、社交媒体、电子邮件，还是 ChatGPT 这样的 AI 助手。本指南带你用 4 个步骤从零完成设置，然后教你把它连接到 PostingExpress.ai。

如果控制台问你“您的网站已经设置好 Google Analytics 4 了吗？”，照着这一页做就行。做到最后一步时，再回来点击“连接”。

## Search Console 还是 Analytics：我需要哪一个？

两个都需要。它们回答的是不同的问题，而且登录一次 Google，就能把两者都连接到 PostingExpress.ai。

| | Google Search Console | Google Analytics 4 |
|---|---|---|
| **统计什么** | 你的网站在 Google 上出现过的搜索 | 你网站的每一次访问，不管来自哪里 |
| **能显示来自 AI 助手的访问** | 不能 | 能 |
| **需要在网站上加代码** | 只需一次，用来证明网站是你的 | 需要，每个网页上都要有 Google 代码 |
| **从什么时候开始统计** | 从你把网站添加进去的时候 | 从安装代码的时候 |

如果你还没有设置 Search Console，也请照着[我们的 Search Console 指南](/learn/google-search-console-setup)做一遍。

## 开始之前需要准备什么

| 你需要 | 原因 |
|---|---|
| 一个 Google 账号 | Analytics 是挂在 Google 账号下的。可以的话，和 Search Console 用同一个账号。 |
| 一个已发布的网站 | 网站还没公开的话，装了代码也没有访问可统计。 |
| 能进入网站后台 | 用来粘贴你的衡量 ID，或者安装一个插件。 |
| 准确的网址 | 第 2 步创建数据流时要用到。 |

## 第 1 步：创建账号和媒体资源

在 Analytics 里，一个“账号”代表你的企业，一个“媒体资源”（property）代表一个网站。

::process-steps
---
items:
  - title: "打开 Google Analytics"
    body: "前往 analytics.google.com 并登录。第一次使用时，点击“开始衡量”（Start measuring）。如果你已经有账号，打开“管理”（Admin），点击“创建”（Create），再选择“媒体资源”（Property）。"
  - title: "给账号起名"
    body: "用你的企业名称。数据共享的那些勾选框可以保持原样，也可以取消勾选你不想要的。如果你已经有账号，跳过这一步。"
  - title: "给媒体资源起名"
    body: "用你网站的名称。选择你的时区和币种：报告会按你在这里选的时区来统计。"
  - title: "介绍你的企业"
    body: "选择你的行业和企业规模，再选择你想用 Analytics 做什么。这只会影响 Google 优先给你显示哪些报告。"
  - title: "点击“创建”"
    body: "接受 Google 的条款。接着 Google 会请你添加一个数据流，也就是第 2 步。"
---
::

## 第 2 步：把你的网站添加为网站数据流

数据流就是访问数据的来源。对网站来说，就是网站数据流。

::process-steps
---
items:
  - title: "选择“网站”"
    body: "Google 提供“iOS 应用”、“Android 应用”和“网站”（Web）三个选项。请选“网站”。"
  - title: "输入你的网址"
    body: "输入访客实际使用的网址，例如 www.example.com，再给数据流起个名字，比如“我的网站”。"
  - title: "保持“增强型衡量功能”开启"
    body: "“增强型衡量功能”（Enhanced measurement）会自动替你统计网页浏览、页面滚动和站外链接的点击，不需要再做其他设置。"
  - title: "点击“创建数据流”（Create stream）"
    body: "Google 会显示这个数据流的详细信息。复制其中的衡量 ID（Measurement ID）：它以 G- 开头。"
---
::

::callout{type="warning"}
仔细检查数据流里的网址有没有输错。PostingExpress.ai 会在你的 Analytics 媒体资源中，找出网站数据流的网址与你网站一致的那一个。如果网址不一样，我们就找不到它。
::

以后想再找到衡量 ID，打开**管理**，进入**数据流**（Data streams），再点击你的数据流。

## 第 3 步：在你的网站上安装 Google 代码

Google 代码（Google tag）是一小段代码，用来把每一次访问告诉 Analytics。具体怎么添加，取决于你的网站是用什么搭建的。

### Shopify

::process-steps
---
items:
  - title: "安装 Google & YouTube"
    body: "在 Shopify App Store 中搜索 Google & YouTube 并安装。它是 Google 官方的免费应用。"
  - title: "开始设置 Analytics"
    body: "从“销售渠道”（Sales channels）中打开这个应用。找到询问你是否只想设置 Google Analytics 4 的那一栏，点击“Get started”（开始）。"
  - title: "选择你的媒体资源"
    body: "用第 1 步的那个 Google 账号登录，从列表中选出你的媒体资源，点击“Connect”（连接），再点击“Confirm”（确认）。"
---
::

你的网店必须对外开放：Shopify 说明，网店处于私密模式（访客要输入密码才能进入）时，Analytics 无法统计访问。

### Wix

在 Wix 上，要先升级到 Premium 套餐并连接你自己的域名，才能把访问数据发送到 Analytics。

::process-steps
---
items:
  - title: "打开“Marketing Integrations”"
    body: "在 Wix 控制台中，前往“Settings”，选择“Marketing Integrations”。"
  - title: "连接 Google Tag"
    body: "点击“Google Tag”下面的“Connect”，再点击“Add Google Tag ID”。"
  - title: "粘贴你的衡量 ID"
    body: "粘贴第 2 步得到的 G- 编号，前面不要留空格，然后点击“Save”。"
---
::

### WordPress

- **快捷方式**：安装免费的 **Site Kit by Google** 插件。在 WordPress 后台依次点击“Plugins”（插件）和“Add New”（添加新插件），搜索 Site Kit 就能找到它。设置过程中，勾选连接 Google Analytics 的选项，并选择你的媒体资源。如果 Site Kit 已经设置好了，依次打开 **Site Kit**、**Settings** 和 **Connect More Services**。
- **用其他插件**：很多 SEO 插件和统计插件都有一个填写衡量 ID 的栏目。把 `G-` 编号粘贴进去并保存。

只选一种方法。同一个网站上装了两份代码，每次访问就会被算两次。

### 其他任何网站

在 Analytics 中打开**管理**，进入**数据流**，点击你的数据流，再依次点击**查看代码说明**（View tag instructions）和**手动安装**（Install manually）。复制整段代码，粘贴到你网站的每个网页上，紧跟在开头的 head 标签之后。如果你自己改不了代码，就把这份说明发给帮你搭建网站的人。

## 第 4 步：检查是否生效

1. 在另一个标签页或手机上打开你的网站，点开两三个网页看看。
2. 在 Analytics 中打开**报告**（Reports），再点击**实时**（Realtime）。
3. 几分钟之内，你应该至少看到一位访客：那就是你自己。

Google 表示，安装代码后，数据收集最长可能需要 30 分钟才开始，所以先等一等，不用着急。

::callout{type="tip"}
如果你的网站会弹出 Cookie 提示，没有点接受的访客通常不会被统计。这样一来，Analytics 显示的访问量会比实际少。这是正常的。
::

## 第 5 步：把 Analytics 连接到 PostingExpress.ai

1. 在 PostingExpress.ai 控制台的设置步骤中点击**连接 Analytics**，或者在“集成”页面点击**连接**。
2. 选择你在第 1 步用的那个 Google 账号。
3. 在 Google 的授权页面上，保持勾选 Analytics 选项，然后点击**继续**。

这和 Search Console 用的是同一个 Google 登录，所以只要两个选项都保持勾选，登录一次就能连接两者。我们只读取你的数据，绝不会改动你 Analytics 里的任何东西。

**媒体资源在另一个 Google 账号名下**？用拥有该媒体资源的账号打开 Analytics，前往**管理**，进入**媒体资源访问权限管理**（Property access management），添加你用来连接 PostingExpress.ai 的那个 Google 账号的邮箱地址，并把角色设为**查看者**（Viewer）。“查看者”就够了，因为我们只读取数据。

## 之后会看到什么

| 时间 | 你会看到什么 |
|---|---|
| 30 分钟内 | “实时”报告里出现你自己的访问。 |
| 24 到 48 小时后 | Analytics 的标准报告里出现第一整天的数据。 |
| 在 PostingExpress.ai 中 | 控制台的“流量与竞争对手”页面会显示过去 28 天的数据：每一次访问、访问来源，以及有多少来自 AI 助手。 |
| 永远看不到 | 安装代码之前的访问。 |

## 如果遇到问题

| 问题 | 可能的原因 | 怎么办 |
|---|---|---|
| “实时”报告里一个人也没有 | 代码没有装到已上线的网站上，或者你拒绝了 Cookie 提示 | 重新检查第 3 步，自己访问时接受 Cookie，再等 30 分钟 |
| 每次访问都被算了两次 | 代码被加在了两个地方 | 保留一个，删掉另一个 |
| PostingExpress.ai 找不到你网站的媒体资源 | 数据流里的网址不一样，或者媒体资源在另一个 Google 账号名下 | 在“管理”下的“数据流”中改正网址，或者把你的账号添加为“查看者” |
| 数字比你预想的低很多 | 拒绝 Cookie 的访客不会被统计 | 不用处理：拿这个月和上个月比，不要和其他工具比 |

## 你的设置清单

::checklist
---
title: "Google Analytics 4：设置完成"
items:
  - "我有一个 Analytics 账号，并为我的网站建了一个媒体资源。"
  - "网站数据流里的网址和我的网站完全一致。"
  - "Google 代码只安装了一次，而且每个网页上都有。"
  - "我在“实时”报告里看到了自己的访问。"
  - "Analytics 已用同一个 Google 账号连接到 PostingExpress.ai。"
---
::

## 下一步

两个工具都连接好之后，控制台就能告诉你人们在搜什么，以及他们来到网站后做了什么。至于 AI 助手提到你的生意有多频繁，Analytics 是看不到的。想跟踪这一点，请阅读[如何衡量你的 AI 可见度](/learn/measure-ai-visibility)。还没用 PostingExpress.ai？在 [SEO 与 GEO 示例报告](/results)里看看控制台和报告是什么样子。
