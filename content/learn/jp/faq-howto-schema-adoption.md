---
title: "WordPress と Shopify ブログにおける FAQ・HowTo スキーマの採用"
description: "パイロット調査：発見したブログ上の FAQPage — WordPress 1.9%（n=52）、Shopify 0.7%（n=150）。"
level: intermediate
topic: content
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "ブログ URL 上の WordPress FAQ：1.9%（n=52）。"
  - "ブログ URL 上の Shopify FAQ：0.7%（n=150）。"
  - "トップページの FAQ/HowTo はまだ珍しい。"
  - "ページに実際にある FAQ とハウツーだけをマークアップしましょう。"
faq:
  - q: "ブログがないサイトはどうしますか？"
    a: "それでも n に含めます。ブログ発見は低くなり、ブログ・スキーマ率はプラットフォーム全体のサンプルに対するものです。"
  - q: "FAQ スキーマは AI Overviews を保証しますか？"
    a: "いいえ。機械が Q&A コンテンツを理解する助けにはなりますが、引用はほか多くの要因に依ります。"
related: ["schema-markup-guide", "query-fan-out-ai-overviews", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "ページに合うところへ FAQ または HowTo の JSON-LD を追加しましょう。"
  button: "無料のスキーマジェネレーターを開く"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "a3ea22a096c6070c"
translatedFromCard: "2f9640902a5f2344"
---

FAQPage と HowTo のマークアップは、「AI Overview 対応」チェックリストでよく出てきます。WordPress と Shopify のサンプルについて、**トップページ**と**発見可能なブログ URL**でこれらの型を探しました。

::stat-row
---
items:
  - value: "1.9%"
    label: "発見したブログ URL に FAQPage がある WordPress サイトの割合。"
    source: "SEOExpress.ai FAQ/HowTo スキーマ・パイロット調査、2026 年 12 月（n=52 WordPress）"
  - value: "0.7%"
    label: "発見したブログ URL に FAQPage がある Shopify サイトの割合。"
    source: "SEOExpress.ai FAQ/HowTo スキーマ・パイロット調査、2026 年 12 月（n=150 Shopify）"
  - value: "17.3%"
    label: "発見したブログ URL に Article/BlogPosting がある WordPress サイトの割合。"
    source: "SEOExpress.ai FAQ/HowTo スキーマ・パイロット調査、2026 年 12 月（n=52）"
---
::

## WordPress（n=52）

| シグナル | 割合 |
|---|---:|
| ブログ URL を発見 | 88.5% |
| トップページの FAQPage | 13.5% |
| トップページの HowTo | 0% |
| ブログ URL の FAQPage | 1.9% |
| ブログ URL の HowTo | 1.9% |
| ブログ URL の Article/BlogPosting | 17.3% |

## Shopify（n=150）

| シグナル | 割合 |
|---|---:|
| ブログ URL を発見 | 90.7% |
| トップページの FAQPage | 3.3% |
| トップページの HowTo | 0.7% |
| ブログ URL の FAQPage | 0.7% |
| ブログ URL の HowTo | 0% |
| ブログ URL の Article/BlogPosting | 17.3% |

::bar-chart
---
title: "発見したブログ URL 上の FAQPage"
unit: "%"
max: 100
items:
  - label: "WordPress"
    value: 1.9
  - label: "Shopify"
    value: 0.7
source: "SEOExpress.ai FAQ/HowTo スキーマ・パイロット調査、2026 年 12 月"
---
::

## これが意味すること

1. **トップページの FAQ マークアップは珍しい** — FAQ スキーマは、実際に質問に答えるページに置きましょう。
2. **ブログ上の Article スキーマは、多くのサンプルで FAQ/HowTo より多い。**
3. **手順のないところに HowTo マークアップを捏造しないでください。**
4. **構造化データは明確さを支える**のであって、AI Overview の引用を保証しません。

## ツール

- [スキーママークアップジェネレーター](/tools/schema-generator)
- ガイド：[スキーママークアップ](/learn/schema-markup-guide)、[クエリ・ファンアウト](/learn/query-fan-out-ai-overviews)

## 調査方法のメモ

- ブログ探査は一般的なパス（`/blog`、`/blogs/news`、…）と、いくつかのトップページリンクを試します。
- ブログ URL が応答しなければ、そのサイトのブログ・スキーマ指標は 0 のままです。
- OpenRouter は使っていません。

## このパイロット調査の読み方

どの割合も、**すべて読み取れたサイト**のスナップショットとして扱い、インターネット全体の全数調査とは考えないでください。レート制限や認証チャレンジを返したり、自動取得を落とすホストは分母に入りません。その偏りは、礼儀正しいクローラーにすでに応答しているサイトに有利になりがちです。公平な技術ベースラインを求める運用者には有用ですが、これらの数字があたかも市場の全ストアを表すように見せかけるのは正しくありません。

2つのプラットフォームや市場を並べるときは、クローラールールとコンテンツ品質の意見を混ぜるのではなく、**同じシグナル**（例：GPTBot のブロック）を比べてください。この調査シリーズは、当社の無料ツールがすでに示している HTTP 層に意図的に留まっています。つまり robots.txt の判定、`llms.txt` の有無と簡単な品質区分、トップページ（場合によってはブログ）のスキーマ種別、サイトマップの宣言、言語属性です。有料モデルに、あるブランドが引用に「値するか」を尋ねることはしません。

ある列の **n** がごく小さいときは、引用する際にそのことを明記してください。方向性を示す Wix やパブリッシャーのセルでも、正直なサンプルサイズを付けて公開する価値はあります。プラットフォーム全体についての拡散しやすい主張に変える価値はありません。

## これらのシグナルが GEO でも重要な理由

生成エンジン最適化は、プロンプト一覧やブランド言及だけではありません。閲覧や取得を行うアシスタントは、ページを**取得**し、構造を解析し、事業内容が明確かを判断する必要があります。robots.txt のルールは、学習用クローラーを開けたまま検索向けクローラーから静かに除外したり、その逆をしたりします。Organization スキーマがなくてもクロールは止まりませんが、自分が何者かという機械可読なラベルが失われます。空や定型文の `llms.txt` だけでは順位は崩れませんが、エージェントに重視してほしいページを示す手軽な場所にはなります。

これらの修正は、測定した AI 可視性（固定プロンプト、競合の言及、引用追跡）の代わりにはなりません。自滅を減らすためのものです。このシリーズの調査は、記者・代理店・運用者が逸話の使い回しではなく**一次情報**を引用できるようにするためにあります。

## 測定していないこと

- サイト全体のクロール、JavaScript だけで描画されるコンテンツ、ログイン必須のページ
- ChatGPT、Claude、Perplexity、Google AI Overviews が実際にブランドに言及したかどうか
- コンテンツ品質、E-E-A-T の物語、被リンクのプロフィール
- 有料広告、アプリストアでの掲載、マーケットプレイスの出品
- CDN や WAF ベンダーの正確な指紋（robots.txt のまとまり方だけを述べます）

言及データが必要なら、可視性スキャンや固定プロンプトのパネルを走らせてください。ページ上の文章の手伝いが必要なら、それはこの HTTP パイロット調査とは別の製品の仕事です。

## 数字を読んだあとの実務チェックリスト

1. 公開中の `/robots.txt` を開き、GPTBot、OAI-SearchBot、ClaudeBot、PerplexityBot、Google-Extended が意図どおりか確認しましょう。
2. `/llms.txt` を自分で取得してみましょう。なければ作成し、汎用のエージェント用スタブなら、実際の概要と重要な URL を追加しましょう。
3. トップページのソースで JSON-LD を確認しましょう。最低でも Organization（または LocalBusiness）を入れ、Product/FAQ/HowTo はページ内容が支える場合だけ追加しましょう。
4. 宣言した `Sitemap:` 行が、示したホストそのもので HTTP 200 を返すか確認しましょう。
5. `html lang` を意図して設定しましょう。本当にロケール別があるときだけ hreflang を追加しましょう。
6. セキュリティプラグイン、CDN の「AI bot」プリセット、テーマ変更のたびに再確認しましょう。テンプレートによるブロックが出やすいのはそのタイミングです。

## 再現性と引用

この調査の集計指標は、製品リポジトリの `research/benchmarks-2026/studies/faq-howto-schema-adoption/summary.json` に固定されています。共有クロールプールは `research/benchmarks-2026/pool/results.jsonl` にあります。リードリストやメールは公開しません。数字を引用するときは、調査タイトル、月（2026 年 12 月）、その数字の横に印刷された **n** を明示してください。

SEOExpress.ai の関連する無料ツール：[AI クローラー robots.txt チェッカー](/tools/robots-checker)、[llms.txt ジェネレーター](/tools/llms-txt-generator)、[スキーママークアップジェネレーター](/tools/schema-generator)。関連する Learn ガイド：[AI クローラーと robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt の解説](/learn/llms-txt-explained)、[スキーママークアップ](/learn/schema-markup-guide)。

## まとめ

発見可能なブログ上の FAQ/HowTo 採用は、このパイロットでもまだ限られています（WordPress **52** + Shopify **150**）。本物の Q&A とチュートリアルをマークアップする論拠にはプラットフォーム別の表を引用し、どこにでもスキーマを振りまく論拠にはしないでください。
