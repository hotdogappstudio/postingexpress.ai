---
title: "Audit ng kalidad ng llms.txt: hindi pareho ang mayroon at ang kapaki-pakinabang"
description: "Pilot na nag-uuri ng 200 live na llms.txt file: 64.5% estilo ng Shopify agent, 32.5% brand map."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "64.5% ng na-sample na file ang mukhang agent instruction ng Shopify."
  - "32.5% ang mukhang brand-style na mapa."
  - "25% ng mas malawak na live pool ang walang llms.txt."
  - "Hindi patunay ng paggamit ng mga provider ang pagkakaroon ng file."
faq:
  - q: "“Masama” ba ang Shopify agent llms.txt?"
    a: "Totoong file pa rin ito. Mas makakatulong ito sa shopping agent kaysa sa hand-written brand map. Pagandahin ang buod at mga link kung gusto mong kontrolin ang brand."
  - q: "Binabasa ba ng lahat ng AI system ang llms.txt?"
    a: "Hindi pa kinukumpirma ng lahat ng provider ang paggamit. Ituring ito bilang opsyonal na kalinawan, hindi garantiya ng ranking."
related: ["llms-txt-explained", "ai-crawlers-robots-txt", "schema-markup-guide"]
cta:
  text: "Gumawa ng mas malinaw na llms.txt para sa mahahalagang page mo."
  button: "Buksan ang libreng llms.txt generator"
  to: "/tools/llms-txt-generator"
editor: true
translatedFrom: "5a0295610fc9a229"
translatedFromCard: "c81b1d9d12bf080c"
---

Maraming site ang may ibinabalik na ngayon sa `/llms.txt`. **Hindi kalidad ang pagkakaroon.** Inuri namin ang hanggang 200 live file mula sa crawl namin bilang Shopify-style na agent instruction, brand map, maikling boilerplate, at iba pa.

::stat-row
---
items:
  - value: "64.5%"
    label: "Bahagdan ng na-sample na llms.txt file na mukhang default ng Shopify / agent instruction."
    source: "llms.txt quality audit ng SEOExpress.ai, Disyembre 2026 (n=200)"
  - value: "32.5%"
    label: "Bahagdan na mukhang brand-style na mapa (heading + link / listahan ng page)."
    source: "llms.txt quality audit ng SEOExpress.ai, Disyembre 2026 (n=200)"
  - value: "0%"
    label: "Bahagdan na napakaikliang boilerplate."
    source: "llms.txt quality audit ng SEOExpress.ai, Disyembre 2026 (n=200)"
---
::

## Pag-uuri (n=200 file na mayroon)

| Klase | Bahagdan |
|---|---:|
| Shopify / agent instructions | 64.5% |
| Brand-style na mapa | 32.5% |
| Maikling boilerplate | 0% |
| Iba pa | 3% |

Sa mas malawak na live pool (544 site), **25%** ang walang kwalipikadong `llms.txt` ayon sa depinisyon namin.

::callout{type="warning" title="Ang hindi napatutunayan ng llms.txt"}
Hindi pa kinukumpirma ng lahat ng malalaking AI provider na ginagamit nila ang llms.txt sa pagsagot ng mga tanong. Murang panalo pa rin sa kalinawan ang malakas na file; hindi patunay na invisible ka ang nawawalang file.
::

## Ano ang ibig sabihin nito

1. **Kung nasa Shopify ka, tingnan kung generic agent stub ang file mo** bago magdiwang na “may llms.txt kami.”
2. **Dapat ilista ng brand map ang mga page na gusto mong unahin ng mga assistant.**
3. **Bihirang makatulong ang maikling boilerplate** lampas sa pag-tick sa checkbox.
4. **Gumawa at i-edit** — pagkatapos i-check ulit ang live URL.

## Paano pagandahin ang sa iyo

- [llms.txt generator](/tools/llms-txt-generator)
- Gabay: [paliwanag sa llms.txt](/learn/llms-txt-explained)

## Mga tala sa metodolohiya

- Mayroon = non-HTML na body na lampas 20 character sa `/llms.txt`.
- Heuristic na keyword / istrukturang rule sa body text ang mga klase (hindi human editorial grade).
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

Naka-freeze ang mga aggregate metric para sa pag-aaral na ito sa `research/benchmarks-2026/studies/llms-txt-quality-audit/summary.json` sa product repository. Nasa `research/benchmarks-2026/pool/results.jsonl` ang shared crawl pool. Hindi kami naglalathala ng lead list o mga email. Kapag sinipi mo ang isang figure, pangalanan ang titulo ng pag-aaral, ang buwan (Disyembre 2026), at ang **n** na nakalimbag sa tabi ng figure na iyon.

Mga kaugnay na libreng tool sa SEOExpress.ai: ang [robots.txt checker para sa AI crawler](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), at [schema markup generator](/tools/schema-generator). Kasama sa mga kaugnay na Learn guide ang [mga AI crawler at robots.txt](/learn/ai-crawlers-robots-txt), [paliwanag sa llms.txt](/learn/llms-txt-explained), at [schema markup](/learn/schema-markup-guide).

## Buod

Sa **200** live na `llms.txt` file sa pilot na ito, **64.5%** ang mukhang default ng Shopify agent at **32.5%** ang mukhang brand map. Sipiin ang halo ng klase, hindi lang ang “mayroon / wala.”
