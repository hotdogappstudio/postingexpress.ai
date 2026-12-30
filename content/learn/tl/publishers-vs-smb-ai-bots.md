---
title: "Sino ang mas madalas mag-block ng AI crawler: publisher o SMB shop?"
description: "Pilot: 62.9% ng publisher vs 13% ng SMB shop ang nag-block ng kahit isang AI crawler na sinusubaybayan namin."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Any-AI block rate ng publisher: 62.9% (n=35)."
  - "Any-AI block rate ng SMB: 13% (n=100)."
  - "Hiwalay na dapat pagdesisyunan ang training at search crawler."
  - "Maling default ang pagkopya ng robots.txt ng publisher sa isang shop."
faq:
  - q: "“Mali” ba ang mga block ng publisher?"
    a: "Hindi palagi. Madalas may alalahanin ang newsroom sa lisensya at training. Karaniwang ino-optimize naman ng SMB shop ang discovery."
  - q: "Isinama ba ninyo ang Googlebot?"
    a: "Hiwalay naming iniuulat ang Google-Extended. Nakatuon ang any-AI rollup sa mga AI-oriented token lampas sa klasikong Googlebot/Bingbot."
related: ["ai-crawlers-robots-txt", "which-sources-ai-cites", "measure-ai-visibility"]
cta:
  text: "I-check ang allow at block rule mo para sa mga AI crawler."
  button: "Buksan ang libreng robots.txt checker"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "fb9a4b659d8279ef"
translatedFromCard: "c18f1c97a4c6600e"
---

Madalas pagtalunan ng newsroom at independent publisher ang AI crawling. Karaniwang gustong mahanap ang mga SMB Shopify, WordPress at Wix site. Ikinumpara namin ang block rate para sa malalaking AI crawler sa parehong frame.

::stat-row
---
items:
  - value: "62.9%"
    label: "Mga publisher na nag-block ng kahit isang non-Google/Bing AI crawler na sinusubaybayan namin."
    source: "Publishers vs SMB pilot ng SEOExpress.ai, Disyembre 2026 (n=35 publishers)"
  - value: "13%"
    label: "Mga SMB shop na nag-block ng kahit isang non-Google/Bing AI crawler na sinusubaybayan namin."
    source: "Publishers vs SMB pilot ng SEOExpress.ai, Disyembre 2026 (n=100 SMB)"
  - value: "42.9%"
    label: "Rate ng block sa GPTBot ng publisher."
    source: "Publishers vs SMB pilot ng SEOExpress.ai, Disyembre 2026 (n=35)"
---
::

## Mga rate ng block

| Bot | Publishers (n=35) | SMB shops (n=100) |
|---|---:|---:|
| GPTBot | 42.9% | 4% |
| OAI-SearchBot | 25.7% | 3% |
| ClaudeBot | 57.1% | 7% |
| PerplexityBot | 42.9% | 6% |
| Google-Extended | 28.6% | 5% |
| CCBot | 57.1% | 9% |
| Anumang AI bot na sinusubaybayan namin* | 62.9% | 13% |

\*Hindi itinuturing na “AI block” sa any-AI rollup ang Googlebot/Bingbot lang.

::bar-chart
---
title: "Rate ng block sa GPTBot"
unit: "%"
max: 100
items:
  - label: "Publishers"
    value: 42.9
  - label: "SMB shops"
    value: 4
source: "Publishers vs SMB pilot ng SEOExpress.ai, Disyembre 2026"
---
::

## Ano ang ibig sabihin nito

1. **Magkaiba ang incentive ng publisher at SMB** — asahan ang mas mataas na block sa training bot sa news domain.
2. **Ang SMB shop na kumokopya ng robots.txt ng publisher** ay puwedeng aksidenteng mag-opt out sa answer surface na gusto nila.
3. **Ikumpara ang GPTBot vs OAI-SearchBot** bago i-paste ang listahan ng “block AI.”
4. **Access ito, hindi kalidad ng citation.**

## I-check ang mga rule mo

- [robots.txt checker para sa AI crawler](/tools/robots-checker)

## Mga tala sa metodolohiya

- Publisher frame: curated na news/media domain sa crawl pool.
- SMB frame: detection ng Shopify / WordPress / Wix (at mga naka-tag na frame).
- Nababasang site lang.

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

Naka-freeze ang mga aggregate metric para sa pag-aaral na ito sa `research/benchmarks-2026/studies/publishers-vs-smb-ai-bots/summary.json` sa product repository. Nasa `research/benchmarks-2026/pool/results.jsonl` ang shared crawl pool. Hindi kami naglalathala ng lead list o mga email. Kapag sinipi mo ang isang figure, pangalanan ang titulo ng pag-aaral, ang buwan (Disyembre 2026), at ang **n** na nakalimbag sa tabi ng figure na iyon.

Mga kaugnay na libreng tool sa SEOExpress.ai: ang [robots.txt checker para sa AI crawler](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), at [schema markup generator](/tools/schema-generator). Kasama sa mga kaugnay na Learn guide ang [mga AI crawler at robots.txt](/learn/ai-crawlers-robots-txt), [paliwanag sa llms.txt](/learn/llms-txt-explained), at [schema markup](/learn/schema-markup-guide).

## Buod

Hindi pareho ang rate ng pag-block ng AI crawler ng publisher at SMB shop. Sa pilot na ito (**35** publisher vs **100** SMB), gamitin ang table kapag ipinapaliwanag mo kung bakit mahinang i-paste sa shop na gusto ng AI referral ang “media default” na robots.txt.
