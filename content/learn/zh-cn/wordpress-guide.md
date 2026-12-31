---
title: "WordPress 与 WooCommerce 的 SEO 和 GEO 指南"
description: "如何提升 WordPress 的 SEO 和 AI 可见度：无需插件就能把博客连接到 PostingExpress.ai、与 Yoast 或 Rank Math 配合使用，并设置发布方式。"
level: intermediate
topic: ecommerce
published: "2026-12-08"
updated: "2026-12-14"
readMinutes: 6
paths: ["platform:3"]
takeaways:
  - "WordPress 给你的掌控权最大，但 SEO 效果取决于你自己选择并维护的设置、插件和主机。"
  - "只用一个 SEO 插件（Yoast SEO、Rank Math 或 All in One SEO），配上速度快的主题和好的主机，并让所有东西保持更新。"
  - "WooCommerce 网店需要独一无二的产品描述、产品 Schema 标记、替代文本（alt 文本）和选购指南。"
  - "PostingExpress.ai 不需要插件：你用一个 WordPress 应用程序密码连接博客，再把我们写好的标题和描述粘贴到你自己的 SEO 插件里。"
faq:
  - q: "它能和页面缓存一起用吗？"
    a: "可以。文章会作为普通的 WordPress 文章发布，所以你的缓存插件会像对待你自己写的文章一样对待它们。"
  - q: "文章或修复可以撤销吗？"
    a: "可以。已发布的文章就是一篇普通的 WordPress 文章，你可以在 WordPress 后台编辑、取消发布或删除。修复内容是你自己粘贴进去的文字，所以用同样的方法就能改回去。"
  - q: "我的数据安全吗？"
    a: "应用程序密码不是你的登录密码。它只能通过 WordPress 自带的接口发布文章，你随时可以在 WordPress 个人资料里撤销它，而且我们会把它加密保存。"
  - q: "我需要准备什么？"
    a: "一个使用安全的 https 网址的自托管 WordPress 网站，以及一个有权发布文章的 WordPress 用户：Author（作者）、Editor（编辑）或 Administrator（管理员）。"
  - q: "它支持 Elementor 和区块编辑器吗？"
    a: "支持。文章会以普通文章的形式出现，你可以用网站所用的任何编辑器打开并编辑。"
related: ["shopify-guide", "wix-guide", "schema-markup-guide", "ai-crawlers-robots-txt"]
cta:
  text: "免费检查你的 WordPress 网站，看看该先修复什么。"
  button: "免费检查我的网站"
translatedFrom: "17e448e4c43a696f"
---

互联网上有很大一部分网站是用 WordPress 搭建的，它让你可以完全掌控 SEO。但有掌控权也就有责任：你在主题、插件和主机上做的选择，决定了网站表现的好坏。本指南介绍 WordPress SEO 的一般优先事项，以及如何连接 PostingExpress.ai。

## WordPress SEO 一览

| 方面 | 推荐做法 |
|---|---|
| SEO 插件 | 在 Yoast SEO、Rank Math 和 All in One SEO 中选一个（不要同时用好几个） |
| 主题 | 轻量、快速、移动端友好的主题 |
| 主机 | 可靠、快速、支持 HTTPS 的主机 |
| 固定链接 | 使用“Post name”（文章名）结构，让 URL 清晰易读 |
| 缓存 | 用一个缓存插件来提升速度 |
| 图片 | 经过压缩，并带有替代文本 |
| 站点地图（Sitemap） | 由你的 SEO 插件生成；提交到 Google Search Console：[查看做法](/learn/google-search-console-setup) |
| 安全 | 让 WordPress 核心、主题和插件保持更新；谨慎使用安全插件 |
| Schema 标记 | 由你的 SEO 插件提供；需要时再扩展 |

## 开始之前

你需要一个使用安全的 https 网址的自托管 WordPress 网站，以及一个有权发布文章的 WordPress 用户：Author（作者）、Editor（编辑）或 Administrator（管理员）。连接只需几分钟，而且只需做一次。

## 第 1 步：连接你的博客

[免费检查你的 WordPress 网站](/free-check)只需要它的网址。连接则是为了让 PostingExpress.ai 能把文章发布到你的 WordPress 博客。不用安装任何插件：连接只需做一次，在控制台的“集成”页面用一个应用程序密码完成。[集成介绍页面](/integrations)对比了你在各个平台上能得到什么。

::process-steps
---
items:
  - title: "打开你的个人资料"
    body: "登录你的 WordPress 后台，前往“Users”，再点击“Profile”。如果要以其他用户的身份发布，请前往“Users”，再点击该用户的“Edit”。"
  - title: "生成应用程序密码"
    body: "向下滚动到“Application Passwords”，输入名称 PostingExpress，然后点击“Add New Application Password”。"
  - title: "复制密码"
    body: "复制 WordPress 显示的密码。它不是你的登录密码。"
  - title: "粘贴到 PostingExpress.ai"
    body: "在你的控制台中打开“集成”，选择 WordPress，输入你的博客网址、WordPress 用户名和应用程序密码。"
---
::

::callout{type="tip"}
应用程序密码只能通过 WordPress 自带的接口发布文章。你随时可以在同一个地方撤销它，而且我们会把它加密保存。
::

## 第 2 步：与你的 SEO 插件配合使用

已经在用 Yoast SEO、Rank Math 或 All in One SEO 了？继续用就好。PostingExpress.ai 不会往你的网站里添加任何可能与它冲突的东西：你只需把我们写好的标题和描述粘贴到 SEO 插件自己的字段里。想看看这些建议是什么样子，请打开 [SEO 与 GEO 示例报告](/results)。

| SEO 插件 | 负责什么 | 备注 |
|---|---|---|
| Yoast SEO | 标题、描述、站点地图、Schema 标记 | 使用广泛 |
| Rank Math | 同上，内置的 Schema 标记选项更多 | 热门的替代选择 |
| All in One SEO | 同上 | 另一个老牌选择 |

一次只用一个，因为同时用几个可能会输出重复的标签和 Schema 标记。

## 第 3 步：设置发布方式

- 每篇文章在你的日历里都有一个日期。在“设置”中，选择新文章是等你批准，还是在排定日期自动发布。
- 任何文章在发布之前，你都可以修改。
- 文章发布时，配图会作为特色图片，作者是你连接时使用的 WordPress 用户。
- 每个月替你写多少篇文章，取决于你的套餐：参见[套餐与价格](/pricing)。

## 第 4 步：WooCommerce 网店

如果你用 WooCommerce 卖东西，产品页面需要格外用心。

| 任务 | 为什么有帮助 |
|---|---|
| 为搜索而写的、更好的产品描述和分类描述 | 用独一无二、有用的文字取代供应商提供的文案 |
| 为每张产品照片写图片替代文本 | 有利于图片搜索和无障碍访问 |
| 包含价格、库存和评价的产品 Schema 标记 | 有资格获得更丰富的搜索结果展示，也让 AI 看到更清楚的事实 |
| 链接到你的产品的选购指南 | 抓住带“最好”字样的搜索和对比类搜索 |
| 清晰的分类结构 | 对爬虫和购物者都有帮助 |
| 快速的产品页面 | 更好的体验和转化 |

## WordPress 的 AI 就绪检查清单

::checklist
---
title: "为 AI 助手做好准备"
items:
  - "检查你的 robots.txt 以及任何安全插件或 CDN 有没有屏蔽 AI 搜索爬虫。"
  - "为你的组织或本地商家、产品和常见问题添加 Schema 标记。"
  - "写常见问题板块，用纯文本回答客户真正会问的问题。"
  - "在你的内容上显示作者姓名、日期和联系方式。"
  - "让你的名称、地址和电话号码在你的网站和 Google Business Profile 上完全一致。"
  - "基础工作做完之后，可以考虑添加 llms.txt。"
---
::

## 按价值排序的 WordPress 修复项

分数是我们编辑部针对一个典型的小型 WordPress 网站，权衡可能的效果与工作量后做出的评估，不是实测数据。

::ranking-table
---
title: "小型网站的 WordPress SEO 修复项（编辑部评估）"
scoreLabel: "优先级"
headers: ["效果", "工作量", "成本"]
rows:
  - name: "确保“Discourage search engines”（建议搜索引擎不索引本站点）没有勾选，并且没有任何东西屏蔽爬虫"
    score: 98
    cells: ["非常高", "低", "免费"]
  - name: "只保留一个 SEO 插件，并给每个关键页面写独一无二的标题和描述"
    score: 92
    cells: ["高", "低", "免费"]
  - name: "使用速度快的主题、优质的主机和一个缓存插件"
    score: 86
    cells: ["高", "中", "免费到主机费用"]
  - name: "改用文章名固定链接（如果是老网站，要设置重定向）"
    score: 76
    cells: ["中", "低到中", "免费"]
  - name: "压缩图片并添加替代文本"
    score: 74
    cells: ["中", "中", "免费到低"]
  - name: "删除内容单薄的标签页和归档页，或将其设为 noindex"
    score: 66
    cells: ["中", "低", "免费"]
  - name: "让 WordPress 核心、主题和插件保持更新"
    score: 64
    cells: ["中（安全和速度）", "低", "免费"]
  - name: "添加组织或本地商家的 Schema 标记；WooCommerce 网店再加上产品 Schema 标记"
    score: 62
    cells: ["中", "低", "免费"]
---
::

## 选择主题

主题决定了速度、移动端布局和 HTML 是否干净。定下来之前，先把候选主题比较一番。

| 问题 | 好的迹象 | 警示信号 |
|---|---|---|
| **主题有多重**？ | 轻量；不用装多少额外插件就能用 | 基本功能都要靠很多附加组件 |
| **移动端设计** | 在手机上好看，加载也快 | 以电脑端为主的布局硬挤到手机上 |
| **页面速度** | 演示站通过了 Core Web Vitals（要亲自测一下） | 演示站很慢，满是轮播图和动画 |
| **更新** | 开发者定期更新 | 一年或更久没有更新 |
| **页面构建器** | 输出的代码干净 | 每个元素外面套着几十层嵌套容器 |
| **Schema 标记和 SEO 插件** | 能与你的 SEO 插件配合 | 自己添加会产生冲突的 Schema 标记 |

## 插件审查

每个插件都会增加代码和风险，有时还会带来重复的标签。每年把你的插件检查两次。

| 插件类型 | 保留几个？ | 检查 |
|---|---|---|
| **SEO** | 一个 | 没有第二个插件在写标题或站点地图 |
| **缓存** | 一个 | 页面有改动时会清除缓存 |
| **安全** | 一个 | 没有屏蔽搜索爬虫或 AI 爬虫 |
| **图片压缩** | 一个 | 新上传的图片会自动压缩 |
| **页面构建器** | 需要的话，一个 | 输出干净、速度快 |
| **其他所有插件** | 越少越好 | 不用的就删掉 |

## WordPress 30 天计划

| 周 | 重点 | 成果 |
|---|---|---|
| **第 1 周** | 检查爬虫设置；选定一个 SEO 插件；为最重要的五个页面设置标题和描述 | 能被找到，信息清楚 |
| **第 2 周** | 速度：缓存、图片压缩、主题检查、清理插件 | 更快的网站 |
| **第 3 周** | 固定链接、内容单薄的页面、Schema 标记、常见问题板块、作者和联系方式 | 结构和信任 |
| **第 4 周** | 连接 PostingExpress.ai；开始发布；把网站添加到 Search Console；检查 AI 爬虫能否访问 | 为持续增长做好了准备 |

## 常见的 WordPress SEO 问题

| 问题 | 为什么重要 | 解决办法 |
|---|---|---|
| 同时启用了两个 SEO 插件 | 标签重复或互相冲突 | 只留一个 |
| 勾选了“Discourage search engines”（建议搜索引擎不索引本站点） | 会完全阻止收录 | 在 Settings（设置）的 Reading（阅读）里取消勾选 |
| 主题慢或插件太多 | 页面体验差 | 精简并使用缓存 |
| 默认的固定链接（?p=123） | URL 让人看不懂 | 改用文章名结构 |
| 插件过时 | 有安全风险和程序错误 | 定期更新 |
| 内容单薄的标签页和分类页 | 低价值的页面被收录 | 设为 noindex，或加以改进 |

## 常见问题

**它能和页面缓存一起用吗**？可以。文章会作为普通的 WordPress 文章发布，所以你的缓存插件会像对待你自己写的文章一样对待它们。

**文章或修复可以撤销吗**？可以。已发布的文章就是一篇普通的 WordPress 文章，你可以在 WordPress 后台编辑、取消发布或删除。修复内容是你自己粘贴进去的文字，所以用同样的方法就能改回去。

**我的数据安全吗**？应用程序密码不是你的登录密码。它只能通过 WordPress 自带的接口发布文章，你随时可以在 WordPress 个人资料里撤销它，而且我们会把它加密保存。

## 下一步

连接你的博客，查看第一份待办清单，并粘贴第一批修复内容。然后阅读 [AI 爬虫与 robots.txt](/learn/ai-crawlers-robots-txt) 和 [Schema 标记指南](/learn/schema-markup-guide)。
