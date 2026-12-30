---
title: "GPTBot と OAI-SearchBot：サイトが学習と検索を取り違える頻度"
description: "パイロット調査（n=500）：OAI-SearchBot を許可しつつ GPTBot をブロックしていたのは 3%。"
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "OAI-SearchBot を許可しつつ GPTBot をブロックしていたのは 3%（n=500）。"
  - "OAI-SearchBot をブロックしていたのは 1.8%。"
  - "GPTBot のオプトアウトは、ChatGPT 検索から隠れることと同じではありません。"
  - "テンプレートの「AI をブロック」リストは、しばしばこの区別を無視します。"
faq:
  - q: "GPTBot をブロックすると ChatGPT 検索から見えなくなりますか？"
    a: "それだけでは見えなくなりません。OpenAI の資料では、OAI-SearchBot は ChatGPT 検索用、GPTBot は学習用とされています。"
  - q: "ChatGPT-User はどうですか？"
    a: "そのトークンは、人が ChatGPT にページを開くよう頼んだときに使われます。表では別に報告しています。"
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "ドメインの GPTBot と OAI-SearchBot の判定を確認しましょう。"
  button: "無料の robots.txt チェッカーを開く"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "d837fdb30de67550"
translatedFromCard: "33e31839d1716c7e"
---

OpenAI は学習／モデル用データ収集に **GPTBot**、ChatGPT 検索で引用するページの発見に **OAI-SearchBot** と案内しています。運用者はいまも robots.txt で両者を混同します。稼働中サイトの混合クロールで、その区別がどれだけ現れるかを測りました。

::stat-row
---
items:
  - value: "3%"
    label: "OAI-SearchBot を許可したまま GPTBot をブロックしていた割合。"
    source: "SEOExpress.ai GPTBot 対 OAI-SearchBot パイロット調査、2026 年 12 月（n=500）"
  - value: "1.8%"
    label: "OAI-SearchBot（ChatGPT 検索クローラー）をブロックしていた割合。"
    source: "SEOExpress.ai GPTBot 対 OAI-SearchBot パイロット調査、2026 年 12 月（n=500）"
  - value: "4.8%"
    label: "GPTBot（学習用クローラー）をブロックしていた割合。"
    source: "SEOExpress.ai GPTBot 対 OAI-SearchBot パイロット調査、2026 年 12 月（n=500）"
---
::

## 結果（n=500）

| パターン | 割合 |
|---|---:|
| 両方を許可 | 95.2% |
| GPTBot をブロック、OAI-SearchBot を許可 | 3% |
| OAI-SearchBot をブロック、GPTBot を許可 | 0% |
| 両方をブロック | 1.8% |
| ChatGPT-User をブロック | 2.2% |

::bar-chart
---
title: "OpenAI クローラーのパターン"
unit: "%"
max: 100
items:
  - label: "両方を許可"
    value: 95.2
  - label: "GPTBot のみブロック"
    value: 3
  - label: "OAI-SearchBot のみブロック"
    value: 0
  - label: "両方をブロック"
    value: 1.8
source: "SEOExpress.ai GPTBot 対 OAI-SearchBot パイロット調査、2026 年 12 月（n=500）"
---
::

## これが意味すること

1. **GPTBot だけをブロックしても、ChatGPT 検索からオプトアウトしたことにはなりません。**
2. **ChatGPT 検索で見つかってほしいなら、GPTBot だけでなく OAI-SearchBot を見てください。**
3. **ChatGPT-User** は 3 つ目のトークンです — 人が ChatGPT にページを開くよう頼んだときの取得です。
4. **コピー＆ペーストの「すべての AI をブロック」リスト**は、これらの区別をつぶしがちです。

## 確認方法

- [AI クローラー robots.txt チェッカー](/tools/robots-checker) — GPTBot、OAI-SearchBot、ChatGPT-User など
- ガイド：[どの AI クローラーを許可するか](/learn/ai-crawlers-robots-txt)

## 調査方法のメモ

- コマース、パブリッシャー、キュレーションリストから最大 500 の稼働サイトの混合プール。
- 無料チェッカーと同じ論理で、トップページパスの robots.txt 判定。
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

この調査の集計指標は、製品リポジトリの `research/benchmarks-2026/studies/gptbot-vs-oai-searchbot/summary.json` に固定されています。共有クロールプールは `research/benchmarks-2026/pool/results.jsonl` にあります。リードリストやメールは公開しません。数字を引用するときは、調査タイトル、月（2026 年 12 月）、その数字の横に印刷された **n** を明示してください。

SEOExpress.ai の関連する無料ツール：[AI クローラー robots.txt チェッカー](/tools/robots-checker)、[llms.txt ジェネレーター](/tools/llms-txt-generator)、[スキーママークアップジェネレーター](/tools/schema-generator)。関連する Learn ガイド：[AI クローラーと robots.txt](/learn/ai-crawlers-robots-txt)、[llms.txt の解説](/learn/llms-txt-explained)、[スキーママークアップ](/learn/schema-markup-guide)。

## まとめ

この **n=500** のパイロットでは、学習用（GPTBot）をブロックしつつ ChatGPT 検索（OAI-SearchBot）を開けていたのが **3%** — OpenAI が文書化した区別に合うパターンです。違いを説明するときは表を引用してください。
