---
title: "Adoption ng FAQ at HowTo schema sa blog ng WordPress at Shopify"
description: "Pilot: FAQPage sa natuklasang blog — WordPress 1.9% (n=52), Shopify 0.7% (n=150)."
level: intermediate
topic: content
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "FAQ ng WordPress sa blog URL: 1.9% (n=52)."
  - "FAQ ng Shopify sa blog URL: 0.7% (n=150)."
  - "Bihira pa rin ang FAQ/HowTo sa homepage."
  - "Markahan lang ang FAQ at how-to na talagang nasa page."
faq:
  - q: "Paano kung walang blog ang site?"
    a: "Binibilang pa rin namin ito sa n. Mas mababa ang Blog Found; ang rate ng schema sa blog ay mula sa buong sample ng platform."
  - q: "Garantiya ba ng FAQ schema ang AI Overviews?"
    a: "Hindi. Makakatulong ito sa mga makina na maintindihan ang Q&A content; maraming ibang salik ang citation."
related: ["schema-markup-guide", "query-fan-out-ai-overviews", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Magdagdag ng FAQ o HowTo JSON-LD kung saan bagay sa mga page mo."
  button: "Buksan ang libreng schema generator"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "a3ea22a096c6070c"
translatedFromCard: "2f9640902a5f2344"
---

Madalas banggitin ang FAQPage at HowTo markup sa mga checklist ng “AI Overview readiness.” Hinanap namin ang mga uri na iyon sa **homepage** at sa **matutuklasang blog URL** para sa sample ng WordPress at Shopify.

::stat-row
---
items:
  - value: "1.9%"
    label: "Mga WordPress site na may FAQPage sa natuklasang blog URL."
    source: "FAQ/HowTo schema pilot ng SEOExpress.ai, Disyembre 2026 (n=52 WordPress)"
  - value: "0.7%"
    label: "Mga Shopify site na may FAQPage sa natuklasang blog URL."
    source: "FAQ/HowTo schema pilot ng SEOExpress.ai, Disyembre 2026 (n=150 Shopify)"
  - value: "17.3%"
    label: "Mga WordPress site na may Article/BlogPosting sa natuklasang blog URL."
    source: "FAQ/HowTo schema pilot ng SEOExpress.ai, Disyembre 2026 (n=52)"
---
::

## WordPress (n=52)

| Signal | Bahagdan |
|---|---:|
| Natagpuan ang blog URL | 88.5% |
| FAQPage sa homepage | 13.5% |
| HowTo sa homepage | 0% |
| FAQPage sa blog URL | 1.9% |
| HowTo sa blog URL | 1.9% |
| Article/BlogPosting sa blog URL | 17.3% |

## Shopify (n=150)

| Signal | Bahagdan |
|---|---:|
| Natagpuan ang blog URL | 90.7% |
| FAQPage sa homepage | 3.3% |
| HowTo sa homepage | 0.7% |
| FAQPage sa blog URL | 0.7% |
| HowTo sa blog URL | 0% |
| Article/BlogPosting sa blog URL | 17.3% |

::bar-chart
---
title: "FAQPage sa natuklasang blog URL"
unit: "%"
max: 100
items:
  - label: "WordPress"
    value: 1.9
  - label: "Shopify"
    value: 0.7
source: "FAQ/HowTo schema pilot ng SEOExpress.ai, Disyembre 2026"
---
::

## Ano ang ibig sabihin nito

1. **Bihira ang FAQ markup sa homepage** — ilagay ang FAQ schema sa page na talagang sumasagot ng tanong.
2. **Mas karaniwan ang Article schema sa blog kaysa sa FAQ/HowTo** sa maraming sample.
3. **Huwag gumawa ng HowTo markup** kung walang step-by-step na content.
4. **Sumusuporta ang structured data sa kalinawan**; hindi nito ginagarantiyahan ang citation sa AI Overview.

## Mga tool

- [Schema markup generator](/tools/schema-generator)
- Mga gabay: [schema markup](/learn/schema-markup-guide), [query fan-out](/learn/query-fan-out-ai-overviews)

## Mga tala sa metodolohiya

- Sinusubukan ng blog probe ang karaniwang path (`/blog`, `/blogs/news`, …) at ilang link sa homepage.
- Kung walang blog URL na sumagot, nananatiling zero ang metric ng schema sa blog para sa site na iyon.
- Walang OpenRouter.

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

Naka-freeze ang mga aggregate metric para sa pag-aaral na ito sa `research/benchmarks-2026/studies/faq-howto-schema-adoption/summary.json` sa product repository. Nasa `research/benchmarks-2026/pool/results.jsonl` ang shared crawl pool. Hindi kami naglalathala ng lead list o mga email. Kapag sinipi mo ang isang figure, pangalanan ang titulo ng pag-aaral, ang buwan (Disyembre 2026), at ang **n** na nakalimbag sa tabi ng figure na iyon.

Mga kaugnay na libreng tool sa SEOExpress.ai: ang [robots.txt checker para sa AI crawler](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), at [schema markup generator](/tools/schema-generator). Kasama sa mga kaugnay na Learn guide ang [mga AI crawler at robots.txt](/learn/ai-crawlers-robots-txt), [paliwanag sa llms.txt](/learn/llms-txt-explained), at [schema markup](/learn/schema-markup-guide).

## Buod

Limitado pa rin ang adoption ng FAQ/HowTo sa matutuklasang blog sa pilot na ito (**52** WordPress + **150** Shopify). Sipiin ang table ng platform kapag nangangatwiran ka para markahan ang totoong Q&A at tutorial — hindi para maghasik ng schema saanman.
