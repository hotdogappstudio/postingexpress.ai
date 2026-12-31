---
title: "Google Search Console 设置教程：一步一步教你做"
description: "把你的网站添加到 Google Search Console，验证所有权，提交站点地图，并请 Google 收录你的网页，Shopify、Wix 或 WordPress 网站都能照着做。"
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Google Search Console 是 Google 的免费工具，能告诉你人们是通过哪些搜索来到你网站的。设置大约需要 15 分钟。"
  - "一共 4 步：添加你的网站、证明网站是你的、提交站点地图，再请 Google 收录你最重要的网页。"
  - "Shopify 和 Wix 的站点地图在 /sitemap.xml。WordPress 的在 /wp-sitemap.xml；如果是 SEO 插件生成的，则在 /sitemap_index.xml。"
  - "先做完这些，再把 Search Console 连接到 PostingExpress.ai，并且用同一个 Google 账号登录，这样我们才能读到你在 Google 上的真实数据。"
faq:
  - q: "Google Search Console 是免费的吗？"
    a: "是的。任何网站都可以免费使用，只需要一个 Google 账号。"
  - q: "我的网站要出现在 Google 上，必须用 Search Console 吗？"
    a: "不是必须的。没有它，Google 也能找到你的网站。但有了 Search Console，你可以看到 Google 发现了什么，把站点地图告诉 Google，还能请它早一点收录某个网页。"
  - q: "要多久才能看到数据？"
    a: "Google 表示，添加网站几天后，数据就会开始出现。访客很少的新网站，一开始可能没什么数据。"
  - q: "我该选“网域”（Domain）资源，还是“网址前缀”（URL prefix）资源？"
    a: "两种都能用于 PostingExpress.ai。在 Shopify、Wix 和 WordPress 上，“网址前缀”资源更容易验证。“网域”资源涵盖你网址的所有版本，但你得到购买域名的服务商那里添加一条记录。"
  - q: "我的站点地图在哪里？"
    a: "Shopify 和 Wix：在你的网址末尾加上 /sitemap.xml。WordPress：先试试 /wp-sitemap.xml；如果你用 Yoast SEO 或 Rank Math，就试 /sitemap_index.xml。"
  - q: "PostingExpress.ai 会用我的 Search Console 做什么？"
    a: "它只读取你的数据：点击次数、展示次数，以及带来这些数据的搜索词和网页。它绝不会改动你 Search Console 里的任何东西。"
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "不确定 Google 现在在你的网站上看到了什么？粘贴你的链接，免费检查一次。"
  button: "免费检查我的网站"
translatedFrom: "3d81ed17df11b69b"
---

**Google Search Console** 是 Google 为网站所有者提供的免费工具。它能告诉你：人们通过哪些搜索来到你的网站，你的网页在 Google 上出现了多少次，以及 Google 读取哪些网页时遇到了困难。本指南带你用 4 个步骤从零完成设置，然后教你把它连接到 PostingExpress.ai。

如果控制台问你“您的网站已经设置好 Google Search Console 了吗？”，照着这一页做就行。做到最后一步时，再回来点击“连接”。

## 开始之前需要准备什么

| 你需要 | 原因 |
|---|---|
| 一个 Google 账号 | Search Console 是挂在 Google 账号下的。有一个免费的 Gmail 账号就够了。 |
| 一个已发布的网站 | 如果网站还藏在密码或“即将上线”页面后面，Google 就无法验证它。 |
| 能进入网站后台 | 用来粘贴 Google 给你的一小行代码，或者安装一个插件。 |
| 准确的网址 | 包括 `https://`，以及带不带 `www`，都要和浏览器地址栏里显示的一模一样。 |

::callout{type="tip"}
请使用你的企业会长期保留的 Google 账号。如果是设计师或代理公司用他们自己的账号帮你设置的，事后请他们把你添加为所有者。
::

## 第 1 步：把你的网站添加为资源

Search Console 把每个网站称为一个“资源”（property）。

::process-steps
---
items:
  - title: "打开 Search Console"
    body: "前往 search.google.com/search-console，用你的 Google 账号登录。"
  - title: "点击“添加资源”"
    body: "“添加资源”（Add property）就在左上角的资源列表里。第一次登录时，Google 会直接显示这个表单。"
  - title: "选择资源类型"
    body: "Google 提供两种：“网域”（Domain）和“网址前缀”（URL prefix）。下面的表格可以帮你选择。"
  - title: "输入你的网址"
    body: "选“网址前缀”时，输入带 https:// 的完整网址。选“网域”时，只输入域名，例如 example.com。"
  - title: "点击“继续”（Continue）"
    body: "这时 Google 会列出几种证明网站归你所有的方法。这就是第 2 步。"
---
::

| | 网址前缀 | 网域 |
|---|---|---|
| **输入什么** | `https://www.example.com` | `example.com` |
| **涵盖范围** | 只包括开头与它完全一致的网址 | 所有版本：带和不带 `www` 的，`http` 和 `https` 的 |
| **验证方式** | 有好几种，包括在网站里加一行代码 | 只能到购买域名的服务商那里添加一条记录 |
| **最适合** | 想用快捷方式的 Shopify、Wix 和 WordPress 网站所有者 | 能修改域名设置的网站所有者 |

两种类型都能用于 PostingExpress.ai。如果拿不准，就选“网址前缀”，然后打开你的首页，把浏览器里显示的网址原样输入进去。

## 第 2 步：证明网站是你的

Google 要先确认网站是你的，才会给你看它的数据。具体怎么证明，取决于你的网站是用什么搭建的。

### Shopify

你的网店必须先对外开放：如果网店还要求访客输入密码，Google 就无法验证它。

::process-steps
---
items:
  - title: "复制 HTML 标记"
    body: "在 Google 为“网址前缀”资源显示的验证页面上，展开“HTML 标记”（HTML tag），点击“复制”（Copy）。这个页面先别关。"
  - title: "打开主题的代码"
    body: "在 Shopify 后台，前往“在线商店”（Online Store）。在你的主题旁边打开菜单，选择“编辑代码”（Edit code）。"
  - title: "粘贴标记"
    body: "在“Layout”（布局）文件夹里打开 theme.liquid。在开头的 head 标签正下方找一个空行，把标记粘贴进去，然后点击“保存”（Save）。"
  - title: "点击“验证”"
    body: "回到 Search Console，点击“验证”（Verify）。如果 Google 显示错误，等 15 分钟后再点一次“验证”。"
---
::

### Wix

在 Wix 上，要先升级到 Premium 套餐并连接你自己的域名，网站才能通过 Google 验证。

- **快捷方式**：在 Wix 控制台中打开“SEO Setup Checklist”，完成它的第一步，然后点击 **Connect to Google**。Wix 会替你把网站添加到 Search Console 并提交站点地图，所以你可以跳过第 3 步。
- **手动操作**：在 Google 为“网址前缀”资源显示的验证页面上，展开 **HTML 标记**并复制标记。在 Wix 控制台中打开 **SEO & GEO**，向下滚动到 **Tools and settings**，选择 **Site Verification**，打开 **Google Search Console**，粘贴标记并点击 **Save**。然后回到 Search Console，点击**验证**。

### WordPress

- **快捷方式**：安装免费的 **Site Kit by Google** 插件。在 WordPress 后台依次点击“Plugins”（插件）和“Add New”（添加新插件），搜索 Site Kit 就能找到它。打开 Site Kit，点击 **Sign in with Google**，然后按提示操作。它会替你证明网站是你的，并把网站添加到 Search Console。
- **手动操作**：在 Google 为“网址前缀”资源显示的验证页面上，展开 **HTML 标记**并复制标记。大多数 SEO 插件（包括 Yoast SEO 和 Rank Math）的设置里，都有一个填写 Google 验证代码的栏目。把标记粘贴到那里并保存，然后在 Search Console 中点击**验证**。

### 其他任何网站

如果你能编辑首页的代码，就添加一个“网址前缀”资源并展开“HTML 标记”：把标记粘贴到首页的 head 部分里，发布网站，然后点击“验证”。

如果不能，就选“网域”资源。Google 会给你一小段文字，叫做 TXT 记录。登录你购买域名的那家服务商的网站，把这条记录添加到域名的 DNS 设置里，然后点击“验证”。Google 表示，新记录最长可能要两三天才能被检测到，所以如果验证失败，第二天再试一次。

::callout{type="warning"}
验证通过后，标记或记录要一直留在原处。Google 会不时重新检查，一旦它不见了，你就会失去访问权限。
::

## 第 3 步：提交站点地图

站点地图（Sitemap）是一个列出你网站所有网页的文件。提交站点地图，就是告诉 Google 这个文件在哪里。你不需要上传任何东西。

### 找到站点地图的地址

| 你的网站是用什么搭建的 | 站点地图通常在 |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress，没有 SEO 插件 | `/wp-sitemap.xml` |
| WordPress，使用 Yoast SEO 或 Rank Math | `/sitemap_index.xml` |
| 其他 | 先试试 `/sitemap.xml` |

把这个结尾加到你的网址后面，在浏览器里打开，例如 `https://www.example.com/sitemap.xml`。如果看到一串链接，那就是你的站点地图。

还是不确定？用我们免费的 [AI 爬虫 robots.txt 检查工具](/tools/robots-checker)检查一下你的网站。如果你的网站写明了站点地图的位置，结果里的“列出的站点地图”下面就会显示它的地址。

### 提交给 Google

::process-steps
---
items:
  - title: "打开“站点地图”"
    body: "在 Search Console 左侧菜单的“编制索引”（Indexing）下面，选择“站点地图”（Sitemaps）。"
  - title: "输入站点地图的地址"
    body: "在“添加新的站点地图”（Add a new sitemap）输入框里，输入你找到的结尾，例如 sitemap.xml。地址的开头部分，Google 已经替你填好了。"
  - title: "点击“提交”（Submit）"
    body: "站点地图会出现在下方的列表里。Google 读取之后，它的状态会变成“成功”（Success），这可能需要几天。"
---
::

这件事只需做一次。以后你每添加一个网页、一件产品或一篇博客文章，Shopify、Wix 和 WordPress 都会自动更新站点地图。

## 第 4 步：请 Google 收录你的重要网页

站点地图告诉 Google 你的网站上有哪些网页。“网址检查”（URL Inspection）工具则让你检查单个网页，并请 Google 尽快来访问它。只对首页和最重要的几个网页用它就行，不必每个网页都用。

::process-steps
---
items:
  - title: "粘贴网页地址"
    body: "把网页的完整地址粘贴到 Search Console 顶部的搜索栏里，然后按 Enter 键。"
  - title: "查看结果"
    body: "Google 会显示“网址已收录到 Google”（URL is on Google），或者“网址未收录到 Google”（URL is not on Google）并说明原因。"
  - title: "点击“请求编入索引”（Request indexing）"
    body: "Google 会把这个网页排进队列。Google 表示，收录最长可能需要一两周，而且提交了请求，也不保证网页一定会出现在搜索结果里。"
---
::

每次发布重要的新网页，或者对某个网页做了大改动之后，都照这样再做一遍。

## 第 5 步：把 Search Console 连接到 PostingExpress.ai

现在，控制台有数据可读了。

1. 在 PostingExpress.ai 控制台的设置步骤中点击**连接 Search Console**，或者在“集成”页面点击**连接**。
2. 选择你在第 1 步用的那个 Google 账号。
3. 在 Google 的授权页面上，保持勾选 Search Console 选项，然后点击**继续**。

我们只读取你的数据，绝不会改动你 Search Console 里的任何东西。如果想了解我们收集了你的哪些信息，请[点击这里](/privacy)。

**资源在另一个 Google 账号名下**？用拥有该资源的账号打开 Search Console，前往**设置**（Settings），进入**用户和权限**（Users and permissions），点击**添加用户**（Add user），输入你用来连接 PostingExpress.ai 的那个 Google 账号的邮箱地址。权限选“受限”（Restricted）就够了，因为我们只读取数据。

## 之后会看到什么

| 时间 | 你会看到什么 |
|---|---|
| 当天 | 资源已经建好并通过验证。报告里还是空的。 |
| 几天后 | Search Console 的“效果”（Performance）报告里出现第一批点击次数和展示次数。 |
| 此后每天 | Search Console 的数据通常会晚 2 天左右，所以今天的访问要到后天才会显示。 |
| 在 PostingExpress.ai 中 | 控制台的“首页”和“流量与竞争对手”页面会显示过去 28 天的数据：点击次数、展示次数、热门搜索词和热门页面。 |

## 如果遇到问题

| 问题 | 可能的原因 | 怎么办 |
|---|---|---|
| 验证失败 | 标记还没有出现在已上线的首页上，或者网站还藏在密码后面 | 发布网站，等 15 分钟，再点一次“验证” |
| 站点地图显示“Couldn't fetch”（无法获取） | 地址不对，或者网站屏蔽了 Google | 在浏览器里打开站点地图的地址。如果能打开，就等几天：Google 会自己重试 |
| “站点地图”页面不让你提交 | 你只是这个资源的用户，不是所有者 | 请所有者来提交，或者请对方把你设为所有者 |
| PostingExpress.ai 提示你的网站不在 Search Console 中 | 你连接的 Google 账号，不是拥有该资源的那个账号 | 用正确的账号重新连接，或者在“用户和权限”中添加你的账号 |
| 都设置好了，但数据是零 | 网站是新的，或者 Google 还没有在任何搜索中展示过它 | 耐心等几周，并继续发布有用的网页 |

## 你的设置清单

::checklist
---
title: "Google Search Console：设置完成"
items:
  - "我的网站已添加为资源，并显示为已验证。"
  - "验证用的标记或记录仍在原处。"
  - "我的站点地图已提交，状态为“成功”。"
  - "我已请 Google 收录我的首页和最重要的网页。"
  - "Search Console 已用同一个 Google 账号连接到 PostingExpress.ai。"
---
::

## 下一步

Search Console 显示的是来自 Google 的访问。想看到所有访问，包括 AI 助手带来的访问，还要[设置 Google Analytics 4](/learn/google-analytics-4-setup)。想弄懂这些数字的含义，请阅读[什么是 SEO？](/learn/what-is-seo)。还没用 PostingExpress.ai？[免费网站检查](/free-check)会告诉你 Google 和 AI 助手现在是怎么看你的网站的。
