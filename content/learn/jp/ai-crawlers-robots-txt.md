---
title: "AIクローラーとrobots.txt：どれを許可し、どれをブロックするか"
description: "GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot、Google-Extendedなどの役割が分かる一覧表と、コピーしてすぐ使えるrobots.txtのルールを紹介します。"
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "AI企業は、役割ごとに別々のクローラーを動かしています。回答で引用する情報源を探すもの、ユーザーの依頼でページを取得するもの、モデルの学習用データを集めるものです。それぞれを個別に許可したり、ブロックしたりできます。"
  - "おすすめされたいなら、回答・検索用のクローラー（OAI-SearchBot、Claude-SearchBot、PerplexityBotなど）と、通常の検索クローラー（Googlebot、Bingbot）をブロックしてはいけません。"
  - "GPTBot、ClaudeBot、Google-Extendedといった学習用クローラーをブロックするかどうかは、別の判断です。ブロックしても、それだけでAIの回答やGoogle検索から外れることはありません。"
  - "robots.txtは「お願い」であって、鍵ではありません。結果は無料のチェッカーで確認し、ファイアウォールやCDNもあわせて確認しましょう。"
faq:
  - q: "GPTBotをブロックすると、ChatGPTにおすすめされなくなりますか？"
    a: "OpenAIは、クローラーごとの設定は互いに独立していると説明しています。GPTBotは学習データに関わるもので、OAI-SearchBotはChatGPTの検索でサイトを表示するために使われます。GPTBotだけをブロックしても検索の回答から外れることはないはずですが、OpenAIの最新のドキュメントで確認してください。"
  - q: "Google-Extendedをブロックすると、Googleの検索順位に悪影響がありますか？"
    a: "いいえ。Googleは、Google-Extendedを、コンテンツをGeminiや一部のAI用途に使うかどうかを制御するものだと説明しています。Google検索とAI Overviewsが利用するのはGooglebotです。"
  - q: "すべてのクローラーがrobots.txtに従いますか？"
    a: "信頼できるクローラーは従いますが、従うかどうかは任意です。ユーザーの依頼で動く取得用のボット（人がアシスタントにページを開くよう頼んだ場合）は、運営元によっては扱いが異なることがあります。確実に防ぐ必要があるなら、ファイアウォールやサーバーのルールを使ってください。"
  - q: "robots.txtはどこに置きますか？"
    a: "ドメインのルート（いちばん上の階層）に置きます。つまり https://yourdomain.com/robots.txt です。サブドメインには、それぞれ専用のファイルが必要です。"
  - q: "どうやってテストすればよいですか？"
    a: "当サイトの無料のAIクローラー向けrobots.txtチェッカーをお使いください。標準的なrobots.txtのルールに沿ってあなたのファイルを読み取り、クローラーごとの状態を表示します。"
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "自分のrobots.txtが何を許可しているのか、よく分からないですか？無料のAIクローラーチェッカーなら、数秒で確認できます。"
  button: "無料チェッカーを開く"
  to: "/tools/robots-checker"
translatedFrom: "5f1c354260ff169d"
---

**robots.txt**は、ウェブサイトのいちばん上の階層（ルート）に置くプレーンテキストのファイルで、サイトのどの部分を取得してよいかをクローラーに伝えます。AIでの露出度にとっては、これまでとは違う意味で重要です。AIクローラーの中には、回答で引用する情報源を探すものがあり、それをブロックすると、名前を挙げてもらえる可能性が大きく下がるからです。

::callout{type="tip" title="まず自分のサイトを確認"}
[無料のAIクローラー向けrobots.txtチェッカー](/tools/robots-checker)を使って、下の表のクローラーのうち、どれが今あなたのトップページにアクセスできるかを確かめましょう。
::

## AIクローラーの3つの役割

| 役割 | 何が起きるか | ブロックするとどうなるか |
|---|---|---|
| **検索と回答** | アシスタントがページを見つけて引用できるよう、クローラーがページをインデックス登録する | そのアシスタントの回答で引用される可能性が大きく下がる |
| **ユーザーの依頼による取得** | 人がアシスタントにページを開くよう頼むと、取得用のボットがそのページを訪れる | 頼まれても、アシスタントがあなたのページを読めないことがある |
| **学習** | モデルを作ったり改良したりするために、コンテンツが集められる | あなたのコンテンツは学習に使われない（ルールに従うクローラーの場合） |

## AIクローラーと検索クローラーの一覧表

名前と挙動は、執筆時点で各運営元が公開している情報に基づいています。内容は変わることがあるので、これをあてにする前に、運営元のページで確認してください。

| ユーザーエージェントトークン | 運営元 | 役割 | おすすめされることが目標の場合 |
|---|---|---|---|
| `Googlebot` | Google | 検索のためのクロール。AI Overviewsの情報源にもなる | 許可 |
| `Bingbot` | Microsoft | Bingの検索。Copilotにも情報を提供する | 許可 |
| `OAI-SearchBot` | OpenAI | ChatGPTの検索でサイトを表示する | 許可 |
| `ChatGPT-User` | OpenAI | ChatGPTのユーザーが頼んだときにページを取得する | 許可 |
| `GPTBot` | OpenAI | 学習データを集める | 自分で判断 |
| `Claude-SearchBot` | Anthropic | Claudeの検索結果を改善する | 許可 |
| `Claude-User` | Anthropic | Claudeのユーザーが頼んだときにページを取得する | 許可 |
| `ClaudeBot` | Anthropic | 学習データを集める | 自分で判断 |
| `PerplexityBot` | Perplexity | Perplexityが引用できるページをインデックス登録する | 許可 |
| `Perplexity-User` | Perplexity | ユーザーが頼んだときにページを取得する | 許可 |
| `Google-Extended` | Google | 制御用トークン：Geminiや一部のAI用途でのコンテンツ利用 | 自分で判断（検索には影響しない） |
| `Applebot-Extended` | Apple | 制御用トークン：AppleのAIモデルでのコンテンツ利用 | 自分で判断 |
| `CCBot` | Common Crawl | モデルの学習に広く使われている、公開ウェブデータセット | 自分で判断 |
| `Meta-ExternalAgent` | Meta | MetaのAIモデル向けにコンテンツを集める | 自分で判断 |
| `Bytespider` | ByteDance | ByteDanceのAI製品向けにコンテンツを集める | 自分で判断 |
| `Amazonbot` | Amazon | AlexaとAmazonのAIによる回答 | 関係があれば許可 |

## よくある3つの目的別・コピーして使えるルール

### 目的1：あらゆる場所で見つけてもらう（学習も許可する）

robots.txtがまったくない場合も、これと同じ状態になります。非公開にしたい領域は、ブロックしたままにしておきましょう。

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### 目的2：AIの回答で引用されたいが、モデルの学習には使わせない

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

検索・回答用のクローラー（OAI-SearchBot、ChatGPT-User、Claude-SearchBot、PerplexityBotなど）は名前を挙げていないので、`*` のルールに従い、公開ページを読むことができます。

### 目的3：すべてのAIクローラーをブロックする

これを選ぶのは、どのAI製品にも自分のコンテンツを使わせたくない、引用もされたくないという場合だけにしましょう。おそらくおすすめされなくなることも、受け入れる必要があります。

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

## あなたのビジネスに合うのはどれ？

| ビジネスの種類 | 一般的な選択 | 理由 |
|---|---|---|
| 地域のお店や会社、ショップ、飲食店、クリニック | 目的1または2 | 見つけてもらい、おすすめされたい |
| ネットショップ | 目的1または2 | AIの回答に商品情報が載れば、買い手を呼び込める |
| 有料コンテンツを持つメディア | 目的2または3 | コンテンツの価値を守る。露出が減る代償と比べて判断する |
| 非公開または会員限定のサイト | 目的3とログイン | コンテンツを公開のインデックスに載せない |

## robots.txtに関する数字

Googleは、このファイルの読み取りに関する正確な上限を公開しています。ほかのクローラーは異なるかもしれませんが、安全な目安になります。

::stat-row
---
items:
  - value: "500 KiB"
    label: "Googleが読み取るrobots.txtの最大サイズ。それを超えた部分のルールは無視されます。"
    source: "Google Search Central、robots.txtの仕様"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24時間"
    label: "Googleがrobots.txtを通常キャッシュしておく時間。そのため、変更に気づいてもらえるまで、最大で1日かかることがあります。"
    source: "Google Search Central、robots.txtの仕様"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50,000 URL"
    label: "サイトマップファイル1つあたりの上限（または非圧縮で50 MB）。大きなサイトでは、複数のサイトマップを使います。"
    source: "Google Search Central、サイトマップの作成"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## robots.txtがない、または壊れているとどうなるか

ファイルに何が書いてあるかと同じくらい、ファイルがどう返されるかも重要です。以下は、Googleがそれぞれの応答をどう扱うかです。ほかのクローラーは対応が異なるので、気になるものはテストしてください。

| /robots.txt に対してサーバーが返すもの | Googleの対応 | あなたにとってのリスク |
|---|---|---|
| **200とルール** | ルールに従う | ルールが正しければ、なし |
| **404、またはその他の4xx（429を除く）** | ファイルがないものとして扱う。つまり制限なし | 非公開の領域も含め、すべてがクロール可能になる |
| **リダイレクト**（最大5回まで） | リダイレクトをたどる。それを超えると404として扱う | リダイレクトのループがあると、知らないうちにルールが無効になる |
| **5xx、または429** | 最大12時間クロールを一時停止し、その後は最大30日間、最後に正常に取得できたファイルを使う | サーバーの不具合で、サイト全体のクロールが止まることがある |
| **タイムアウト、またはDNSエラー** | 通常、直るまでクロールを停止する | クロールもAIによる引用も止まる |

## 主なプラットフォームでの変更場所

メニューは変わることがあるので、現在の名称は、お使いのプラットフォームのヘルプページで確認してください。

| プラットフォーム | robots.txtの通常の場所 | よくある落とし穴 |
|---|---|---|
| **WordPress** | SEOプラグインから編集する仮想ファイル、またはサイトのルートにある実際のファイル | サイト全体でクローラーを遠ざけてしまう、セキュリティやプライバシーの設定 |
| **Shopify** | 自動生成されるファイルで、テンプレートを使ってカスタマイズできる | 編集できないと思い込む、または編集するときに初期設定のルールを壊してしまう |
| **Wix** | ダッシュボードのSEOツールのエリアで編集できる | ステージング用の設定や「検索結果に表示しない」設定をオンのままにしている |
| **Squarespace** | 自動生成され、編集できる範囲は限られている | サイト全体を検索に表示するかどうかの切り替えを、誤って使ってしまう |
| **独自構築のサイトやレンタルサーバー** | サイトのルートにあるテキストファイル | サブフォルダにアップロードしてしまう。クローラーはそこを見ない |
| **Cloudflareやその他のCDN** | robots.txtの中ではなく、ボットやAIクローラーの設定の中 | robots.txtで許可していても、それを上書きしてしまうワンクリックのAIボットブロック |

## ダメージの大きい順に見る間違い

見つけてもらいたいお店や会社にとって、それぞれの間違いがどれほど痛手になるかを、当社の編集部が順位付けしました。

::ranking-table
---
title: "robots.txtとクローラーに関する間違い（編集部の評価）"
scoreLabel: "ダメージ"
headers: ["起こりやすさ", "見つけやすさ"]
rows:
  - name: "開発環境やステージング環境から残ったままの、サイト全体への Disallow: /"
    score: 98
    cells: ["よくある", "チェッカーで簡単"]
  - name: "CDNやファイアウォールが、AIや未知のボットをブロックしている"
    score: 90
    cells: ["よくある", "難しい：robots.txtには表れない"]
  - name: "学習をブロックするつもりで、検索クローラー（OAI-SearchBot、PerplexityBot）までブロックしている"
    score: 84
    cells: ["よくある", "チェッカーで簡単"]
  - name: "/robots.txt でのサーバーエラーやリダイレクトのループ"
    score: 78
    cells: ["ときどき", "中"]
  - name: "別のサブドメインのファイルにルールを書いている"
    score: 62
    cells: ["ときどき", "中"]
  - name: "ファイルが500 KiBを超えていて、後ろのほうのルールが無視される"
    score: 40
    cells: ["まれ", "中"]
---
::

## つまずきやすいルール

1. **ユーザーエージェントごとに1つのグループ**。クローラーは、自分の名前が書かれたグループのうち、最も具体的なものに従います。`GPTBot` に専用のグループがあると、`*` のルールはそのクローラーには適用されなくなります。
2. **ルールの順番では決まらない**。一致する部分が最も長いルールが優先され、同じ長さの場合は `Allow` が優先されます。
3. **空の `Disallow:` はすべてを許可する**。`Disallow: /` はすべてをブロックします。
4. **サブドメインごとに専用のファイルが必要**。`shop.yourdomain.com/robots.txt` は別のファイルです。
5. **セキュリティをrobots.txtに頼らない**。robots.txtでブロックしたページでも、リンクを張られたり、人に見られたりすることがあります。
6. **robots.txtが止めるのはクロールであって、インデックス登録ではない**。ページを検索結果に出したくない場合は、クローラーがアクセスできるページに `noindex` のルールを使います。

## クローラーがブロックされるもうひとつの場所：ファイアウォールやCDN

robots.txtにルールがなくても、AIボットをブロックしているサイトはたくさんあります。セキュリティプラグイン、ウェブアプリケーションファイアウォール、CDNは、未知のボットに確認を求めたり、アクセスを拒否したりすることがあります。CDNの中には、ワンクリックでAIボットをブロックする機能を備えたものもあり、新しいサイトでは最初からオンになっている場合があります。チェッカーに「許可」と表示されているのに、アシスタントがまだページを読めないときは、次の点を確認してください。

- CDNやファイアウォールの、ボットまたはAIクローラーに関する設定。
- ボット対策機能のあるWordPressのセキュリティプラグイン。
- レンタルサーバー側のアクセス回数制限や、国単位のブロック。

## うまくいったか確認する

::process-steps
---
title: "4ステップの確認"
items:
  - title: "robots.txtを開く"
    body: "ブラウザで https://yourdomain.com/robots.txt にアクセスし、内容を読みます。HTMLのページが表示された場合、ファイルは存在しません。"
  - title: "チェッカーを実行する"
    body: "無料のAIクローラーチェッカーを使って、トップページに対する各クローラーの状態を確認します。"
  - title: "サーバーログを確認する"
    body: "ログの中でクローラーの名前を探し、実際に訪れていて、正常な応答を受け取っていることを確かめます。"
  - title: "アシスタントで試す"
    body: "検索機能のあるアシスタントに、あなたのサイトのページを要約するよう頼み、読めるかどうかを確かめます。"
---
::

## 次のステップ

よく質問されるもうひとつのファイルについては[llms.txtとは](/learn/llms-txt-explained)を、全体像については[AIアシスタントはおすすめする相手をどう選ぶのか](/learn/how-ai-assistants-choose-who-to-recommend)をお読みください。このチェッカーが読み取るのは、ファイルひとつだけです。[無料ウェブサイトチェック](/free-check)なら、どのAIクローラーがあなたのサイトを読めるかに加えて、そのほかの技術的な問題も分かります。
