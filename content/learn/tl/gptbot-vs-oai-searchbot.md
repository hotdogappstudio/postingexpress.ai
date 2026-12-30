---
title: "GPTBot vs OAI-SearchBot: gaano kadalas pinagpapalit ng mga site ang training at search"
description: "Pilot (n=500): 3% ang nag-block sa GPTBot habang pinapayagan ang OAI-SearchBot."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "3% ang nag-block sa GPTBot habang pinapayagan ang OAI-SearchBot (n=500)."
  - "1.8% ang nag-block sa OAI-SearchBot."
  - "Hindi pareho ang opt-out sa GPTBot at ang pagtatago sa ChatGPT search."
  - "Madalas balewalain ng template na listahan ng “block AI” ang paghihiwalay."
faq:
  - q: "Nagtatago ba ako sa ChatGPT search kapag in-block ko ang GPTBot?"
    a: "Hindi iyon sapat. Idinodokumento ng OpenAI ang OAI-SearchBot para sa ChatGPT search at ang GPTBot para sa training."
  - q: "Paano naman ang ChatGPT-User?"
    a: "Ginagamit ang token na iyon kapag may taong nag-utos sa ChatGPT na buksan ang isang page. Hiwalay namin itong iniuulat sa table."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "Tingnan ang verdict sa GPTBot at OAI-SearchBot para sa domain mo."
  button: "Buksan ang libreng robots.txt checker"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "d837fdb30de67550"
translatedFromCard: "33e31839d1716c7e"
---

Idinodokumento ng OpenAI ang **GPTBot** para sa training / pangongolekta ng data ng model at ang **OAI-SearchBot** para humanap ng page na isa-cite sa ChatGPT search. Pinagpapalit pa rin ito ng mga operator sa robots.txt. Sinukat namin kung gaano kadalas lumalabas ang paghihiwalay na iyon sa mixed crawl ng mga live site.

::stat-row
---
items:
  - value: "3%"
    label: "Bahagdan na nag-block sa GPTBot habang pinapayagan pa rin ang OAI-SearchBot."
    source: "GPTBot vs OAI-SearchBot pilot ng SEOExpress.ai, Disyembre 2026 (n=500)"
  - value: "1.8%"
    label: "Bahagdan na nag-block sa OAI-SearchBot (search crawler ng ChatGPT)."
    source: "GPTBot vs OAI-SearchBot pilot ng SEOExpress.ai, Disyembre 2026 (n=500)"
  - value: "4.8%"
    label: "Bahagdan na nag-block sa GPTBot (training crawler)."
    source: "GPTBot vs OAI-SearchBot pilot ng SEOExpress.ai, Disyembre 2026 (n=500)"
---
::

## Mga resulta (n=500)

| Pattern | Bahagdan |
|---|---:|
| Parehong pinapayagan | 95.2% |
| Bina-block ang GPTBot, pinapayagan ang OAI-SearchBot | 3% |
| Bina-block ang OAI-SearchBot, pinapayagan ang GPTBot | 0% |
| Parehong naka-block | 1.8% |
| Bina-block ang ChatGPT-User | 2.2% |

::bar-chart
---
title: "Mga pattern ng OpenAI crawler"
unit: "%"
max: 100
items:
  - label: "Parehong pinapayagan"
    value: 95.2
  - label: "GPTBot lang ang naka-block"
    value: 3
  - label: "OAI-SearchBot lang ang naka-block"
    value: 0
  - label: "Parehong naka-block"
    value: 1.8
source: "GPTBot vs OAI-SearchBot pilot ng SEOExpress.ai, Disyembre 2026 (n=500)"
---
::

## Ano ang ibig sabihin nito

1. **Ang pag-block sa GPTBot lang ay hindi nangangahulugang nag-opt out ka sa ChatGPT search.**
2. **Kung gusto mong mahanap sa ChatGPT search, bantayan ang OAI-SearchBot**, hindi lang ang GPTBot.
3. **Pangatlong token ang ChatGPT-User** — pagkuha ng page kapag may taong nag-utos sa ChatGPT na buksan ito.
4. **Madalas gumuho ang mga pagkakaibang ito** sa copy-paste na listahan ng “block all AI.”

## Paano i-check

- [robots.txt checker para sa AI crawler](/tools/robots-checker) — GPTBot, OAI-SearchBot, ChatGPT-User at iba pa
- Gabay: [aling mga AI crawler ang papayagan](/learn/ai-crawlers-robots-txt)

## Mga tala sa metodolohiya

- Mixed pool ng hanggang 500 live site mula sa commerce, publisher at curated list.
- Verdict sa robots.txt para sa path ng homepage gamit ang parehong logic ng libreng checker namin.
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

Naka-freeze ang mga aggregate metric para sa pag-aaral na ito sa `research/benchmarks-2026/studies/gptbot-vs-oai-searchbot/summary.json` sa product repository. Nasa `research/benchmarks-2026/pool/results.jsonl` ang shared crawl pool. Hindi kami naglalathala ng lead list o mga email. Kapag sinipi mo ang isang figure, pangalanan ang titulo ng pag-aaral, ang buwan (Disyembre 2026), at ang **n** na nakalimbag sa tabi ng figure na iyon.

Mga kaugnay na libreng tool sa SEOExpress.ai: ang [robots.txt checker para sa AI crawler](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), at [schema markup generator](/tools/schema-generator). Kasama sa mga kaugnay na Learn guide ang [mga AI crawler at robots.txt](/learn/ai-crawlers-robots-txt), [paliwanag sa llms.txt](/learn/llms-txt-explained), at [schema markup](/learn/schema-markup-guide).

## Buod

Sa pilot na ito na **n=500**, **3%** ang nag-block sa training (GPTBot) habang bukas ang ChatGPT search (OAI-SearchBot) — ang pattern na tumutugma sa dokumentadong paghihiwalay ng OpenAI. Sipiin ang table kapag ipinapaliwanag mo ang pagkakaiba.
