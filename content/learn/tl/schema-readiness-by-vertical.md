---
title: "Kahandaan sa schema sa homepage ayon sa vertical"
description: "Pilot ng 138 beauty, fashion, electronics, food at B2B site para sa Organization, Product at FAQ schema."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Limang vertical, 138 nababasang site."
  - "Nag-iiba ang rate ng walang schema ayon sa vertical — tingnan ang results table."
  - "Bihira pa rin ang FAQPage sa homepage sa maraming sample."
  - "I-verify ang JSON-LD sa live HTML, hindi lang sa screen ng app."
faq:
  - q: "Na-crawl ba ninyo ang bawat product page?"
    a: "Hindi. Homepage-level schema lang ang pilot na ito."
  - q: "Pagkabigo ba ang nawawalang Product schema sa homepage?"
    a: "Hindi palagi. Maraming brand ang naglalagay ng Product markup sa product URL. Mas malinaw na baseline miss ang Organization sa homepage."
related: ["schema-markup-guide", "eeat-explained", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Gumawa ng JSON-LD para sa uri ng negosyo mo."
  button: "Buksan ang libreng schema generator"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "9835b1fe3f10c5bf"
translatedFromCard: "28374d7d680fcea6"
---

Sinuri namin ang structured data sa homepage para sa limang vertical — **beauty, fashion, electronics, food at B2B** — hinahanap ang anumang schema, Organization/LocalBusiness, Product, at FAQPage.

::stat-row
---
items:
  - value: "138"
    label: "Mga site sa limang vertical sample sa pilot na ito."
    source: "Schema-by-vertical pilot ng SEOExpress.ai, Disyembre 2026"
  - value: "5"
    label: "Mga vertical na ikinumpara gamit ang parehong check sa schema sa homepage."
    source: "Schema-by-vertical pilot ng SEOExpress.ai, Disyembre 2026"
  - value: "13.6%"
    label: "Rate ng walang schema sa unang vertical row (tingnan ang buong table)."
    source: "Schema-by-vertical pilot ng SEOExpress.ai, Disyembre 2026"
---
::

## Mga resulta ayon sa vertical

| Vertical | n | Walang schema | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
| beauty | 22 | 13.6% | 77.3% | 9.1% | 0% |
| fashion | 17 | 11.8% | 64.7% | 5.9% | 0% |
| electronics | 28 | 32.1% | 53.6% | 3.6% | 0% |
| food | 21 | 42.9% | 38.1% | 9.5% | 4.8% |
| b2b | 50 | 22% | 66% | 6% | 18% |

\*Kasama sa column ng Organization ang mga tugmang LocalBusiness-type.

::bar-chart
---
title: "Bahagdan na walang schema sa homepage"
unit: "%"
max: 100
items:
  - label: "beauty"
    value: 13.6
  - label: "fashion"
    value: 11.8
  - label: "electronics"
    value: 32.1
  - label: "food"
    value: 42.9
  - label: "b2b"
    value: 22
source: "Schema-by-vertical pilot ng SEOExpress.ai, Disyembre 2026"
---
::

## Ano ang ibig sabihin nito

1. **Puwedeng sipiin ng vertical blog ang column ng walang schema** kapag sinasabi nilang “X% ng Y brand ang walang JSON-LD sa homepage.”
2. **Hindi kailangan ng Product schema sa homepage** para sa bawat negosyo — pero karaniwang kailangan ang kalinawan ng Organization.
3. **Bihira pa rin ang FAQPage sa homepage** sa maraming sample; ilagay ang FAQ kung saan nakatira ang mga tanong.
4. **Gumawa ng markup, pagkatapos i-verify sa live HTML.**

## Mga tool

- [Schema markup generator](/tools/schema-generator)
- Gabay: [gabay sa schema markup](/learn/schema-markup-guide)

## Mga tala sa metodolohiya

- JSON-LD at microdata sa homepage lang (hindi bawat product URL).
- Galing sa curated list namin sa crawl pool ang mga vertical tag.
- Nababasang site lang; nag-iiba ang n kapag mas kaunti ang kandidatong sumagot.

## Paano basahin ang pilot na ito

Ituring ang bawat porsyento bilang snapshot ng **mga site na nabasa namin nang buo**, hindi bilang census ng internet. Ang mga host na nagre-rate-limit, humahamon, o nagba-drop ng automated fetch ay hindi pumapasok sa denominator. Karaniwang pumapabor ang bias na iyon sa mga site na sumasagot na sa magalang na crawler — kapaki-pakinabang para sa mga operator na gusto ng patas na teknikal na baseline, at hindi tapat kung may magpapanggap na inilalarawan ng mga numerong ito ang bawat store sa isang market.

Kapag magkatabi ang dalawang platform o market, ikumpara ang **parehong signal** (halimbawa ang mga block sa GPTBot) sa halip na paghaluin ang isang crawler rule at isang opinyon tungkol sa kalidad ng content. Sadyang nananatili ang serye ng pananaliksik na ito sa HTTP layer na inilalantad na ng mga libreng tool namin: mga verdict sa robots.txt, pagkakaroon ng `llms.txt` at simpleng uri ng kalidad, mga uri ng schema sa homepage (at minsan sa blog), deklarasyon ng sitemap, at mga language attribute. Hindi namin tinatanong ang mga bayad na model kung “karapat-dapat” bang i-cite ang isang brand.

Kung maliit ang **n** sa isang column, sabihin ito kapag sinipi mo. Kapaki-pakinabang pa ring ilathala ang directional na cell ng Wix o publisher na may tapat na sample size; hindi sulit gawing viral claim tungkol sa buong platform.

## Bakit mahalaga pa rin ang mga signal na ito para sa GEO

Hindi lang listahan ng prompt at pagbanggit ng brand ang generative engine optimization. Kailangan pa rin ng mga assistant na nagba-browse o nagre-retrieve na **kunin** ang isang page, i-parse ang istruktura, at magpasya kung malinaw ang negosyo. Puwedeng tahimik kang alisin ng isang robots.txt rule sa search-oriented crawler habang bukas pa ang training crawler — o ang kabaligtaran. Hindi haharangin ng nawawalang Organization schema ang isang crawl, pero inaalis nito ang madaling machine-readable na label kung sino ka. Hindi magiging dahilan ng pagbagsak ng ranking ang walang laman o boilerplate na `llms.txt` mag-isa; murang paraan pa rin ito para ituro ang mga agent sa mga page na mahalaga sa iyo.

Wala sa mga ayos na ito ang pumapalit sa nasusukat na AI visibility (nakapirming prompt, pagbanggit ng kakompitensya, pagsubaybay sa citation). Inaalis nila ang sariling pagkakamali. Mayroon ang mga pag-aaral sa seryeng ito para may **primary source** na masipi ang mga mamamahayag, ahensya at operator sa halip na i-recycle ang mga anekdota.

## Ang hindi namin sinukat

- Buong-site na crawl, content na JavaScript-rendered lang, o mga naka-login na page
- Kung talagang binanggit ng ChatGPT, Claude, Perplexity o Google AI Overviews ang isang brand
- Kalidad ng content, mga naratibo ng E-E-A-T, o mga backlink profile
- Bayad na ad, presensya sa app store, o mga listing sa marketplace
- Eksaktong fingerprint ng CDN o WAF vendor (iniilarawan lang namin ang clustering sa robots.txt)

Kung kailangan mo ng data sa pagbanggit, magpatakbo ng visibility scan o nakapirming prompt panel. Kung kailangan mo ng tulong sa on-page copy, iba iyon sa product job kumpara sa HTTP pilot na ito.

## Praktikal na checklist pagkatapos mong basahin ang mga numero

1. Buksan ang live mong `/robots.txt` at kumpirmahin na tugma ang GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot at Google-Extended sa intensyon mo.
2. I-fetch mismo ang `/llms.txt`. Kung wala, gumawa ng isa. Kung generic agent stub ito, idagdag ang totoong buod mo at mahahalagang URL.
3. Tingnan ang source ng homepage para sa JSON-LD. Kumpirmahin ang Organization (o LocalBusiness) bilang minimum; magdagdag ng Product/FAQ/HowTo kung saan lang sinusuportahan ng content ng page.
4. Kumpirmahin na ang anumang `Sitemap:` line ay nagbabalik ng HTTP 200 sa eksaktong host na idineklara mo.
5. Itakda nang sadya ang `html lang`. Magdagdag ng hreflang kung mayroon ka talagang mga locale variant.
6. I-check ulit pagkatapos ng bawat security plugin, CDN “AI bot” preset, o pagbabago sa theme — doon lumalabas ang mga template block.

## Reproducibility at pagsipi

Naka-freeze ang mga aggregate metric para sa pag-aaral na ito sa `research/benchmarks-2026/studies/schema-readiness-by-vertical/summary.json` sa product repository. Nasa `research/benchmarks-2026/pool/results.jsonl` ang shared crawl pool. Hindi kami naglalathala ng lead list o mga email. Kapag sinipi mo ang isang figure, pangalanan ang titulo ng pag-aaral, ang buwan (Disyembre 2026), at ang **n** na nakalimbag sa tabi ng figure na iyon.

Mga kaugnay na libreng tool sa SEOExpress.ai: ang [robots.txt checker para sa AI crawler](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), at [schema markup generator](/tools/schema-generator). Kasama sa mga kaugnay na Learn guide ang [mga AI crawler at robots.txt](/learn/ai-crawlers-robots-txt), [paliwanag sa llms.txt](/learn/llms-txt-explained), at [schema markup](/learn/schema-markup-guide).

## Buod

Sa **138** site, nag-iiba pa rin ang adoption ng schema sa homepage ayon sa vertical. Gamitin ang table bilang masisip na pilot, hindi bilang claim tungkol sa bawat brand sa bawat industriya.
