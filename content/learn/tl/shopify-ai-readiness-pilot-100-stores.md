---
title: "Sinuri namin ang 100 Shopify store na naka-tag bilang Hong Kong kung handa na sila sa AI search"
description: "Orihinal na pilot study: 100 Shopify store mula sa isang pampublikong directory sa Hong Kong ang sinuri para sa OAI-SearchBot, GPTBot, llms.txt at schema sa homepage, kasama ang metodolohiya at tapat na paglalahad ng mga limitasyon."
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Sa pilot na ito na may 100 store, 0% ang nag-block sa OAI-SearchBot (ChatGPT search) sa robots.txt."
  - "3% ang nag-block sa GPTBot; 4% ang walang llms.txt; 7% ang walang schema na nakita sa homepage."
  - "Ang mga default ng Shopify platform ay naglalagay na ngayon ng Agent Instructions sa /llms.txt para sa maraming mas malalaking store."
  - "Hindi pareho ang teknikal na access ng crawler at ang mairekomenda: sukatin pa rin nang hiwalay ang mga pagbanggit sa iyo ng AI."
faq:
  - q: "Kapag in-block ang GPTBot, mawawala ba ang store sa ChatGPT search?"
    a: "Hindi iyon sapat para mawala ka. Ayon sa dokumentasyon ng OpenAI, para sa ChatGPT search ang OAI-SearchBot at para sa training ang GPTBot. Sa pilot na ito, ang pag-block lang sa OAI-SearchBot ang itinuturing naming “mahirap lumabas sa ChatGPT search.”"
  - q: "Sapat na ba ang 100 store?"
    a: "Isa itong pilot na primary source, hindi census. Sinasabi namin ang sampling frame (listahan ng StoreDetector na naka-tag bilang Hong Kong) at na may ilang kandidatong hindi nabasa dahil sa rate limit."
  - q: "Gumamit ba kayo ng bayad na AI para i-score ang mga store?"
    a: "Hindi. Ang batch job ay nagda-download lang ng homepage, robots.txt at llms.txt, kaparehong uri ng mga libreng check na ginagawa ng mga pampublikong tool namin."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "Alamin kung pinapayagan ng robots.txt mo ang GPTBot, OAI-SearchBot at iba pang AI crawler."
  button: "Buksan ang libreng robots.txt checker"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "755d1d549fde9e62"
translatedFromCard: "2b1a7fdb7057788a"
---

Nagsagawa kami ng **pilot na teknikal na check** sa 100 aktibong Shopify store na naka-tag bilang Hong Kong sa isang pampublikong directory ng mga store. Simple ang tanong: ilan ang mukhang “invisible” sa ChatGPT batay sa tatlong signal na sinusukat na ng scanner namin, ang mga rule para sa crawler sa robots.txt, ang `llms.txt` file, at ang schema markup sa homepage?

Hindi nakakatakot na headline ang maikling sagot. **Wala ni isa sa 100 store ang nag-block sa OAI-SearchBot**, ang crawler na idinodokumento ng OpenAI para sa ChatGPT search. May ilang nagba-block pa rin sa GPTBot (training), may ilang walang schema sa homepage, at may ilang walang `llms.txt`. Karamihan sa sample ay pinapayagan na ang mga crawler na kaugnay ng ChatGPT at may structured data na.

Pilot ito, hindi census ng lahat ng Shopify store sa Asia. Ang mga numero sa ibaba ay mula lang sa mga store na nabasa namin nang buo.

::stat-row
---
items:
  - value: "0%"
    label: "Bahagdan ng 100 store sa pilot na nag-block sa OAI-SearchBot (ChatGPT search) sa robots.txt."
    source: "AI-readiness pilot ng SEOExpress.ai, Disyembre 2026 (n=100 Shopify store)"
  - value: "3%"
    label: "Bahagdan na nag-block sa GPTBot (training crawler ng OpenAI)."
    source: "AI-readiness pilot ng SEOExpress.ai, Disyembre 2026 (n=100)"
  - value: "7%"
    label: "Bahagdan na walang schema markup na nakita sa homepage."
    source: "AI-readiness pilot ng SEOExpress.ai, Disyembre 2026 (n=100)"
---
::

## Ang sinukat namin

Ginamit naming muli ang parehong libre at HTTP-only na mga check sa likod ng mga pampublikong tool at pre-signup scan namin, walang bayad na AI call at walang buong GEO report para sa customer.

| Signal | Paano namin binasa | Bakit mahalaga |
|---|---|---|
| **OAI-SearchBot** | Mga rule sa robots.txt para sa path ng homepage | Crawler ng OpenAI na naghahanap ng mga site na isa-cite sa ChatGPT search |
| **GPTBot** | Parehong robots.txt reader | Pangongolekta ng data para sa training at model, hiwalay na desisyon sa search |
| **ChatGPT-User** | Parehong robots.txt reader | Kumukuha ng page kapag may taong nag-utos sa ChatGPT na buksan ito |
| **llms.txt** | GET `/llms.txt`; itinuturing na mayroon kung hindi HTML ang laman at lampas 20 character | Plain-text na mapa na binabasa ng ilang agent; hindi pa kinukumpirma ng lahat ng malalaking provider na ginagamit nila ito |
| **Schema** | JSON-LD `@type` at microdata `itemtype` sa homepage | Tumutulong sa mga makina na maintindihan ang negosyo, mga produkto at mga FAQ |

Sa pag-aaral na ito, ang “mahirap lumabas sa ChatGPT search” ay nangangahulugang **naka-block ang OAI-SearchBot**. Hindi itinuturing na invisible sa ChatGPT search ang pag-block lang sa GPTBot. Tugma ito sa paghihiwalay ng OpenAI sa training crawler at search crawler sa dokumentasyon nito, at sa tip na ipinapakita na namin sa produkto.

## Paano namin binuo ang sample

1. Kinuha ang mga kandidatong domain mula sa pampublikong [listahan ng Shopify sa Hong Kong ng StoreDetector](https://storedetector.com/shopify-stores/hong-kong) (table na naka-rank ayon sa traffic, noong kalagitnaan ng Disyembre 2026).
2. Sinuri ang bawat kandidato gamit ang batch script namin (`scripts/benchmark-ai-readiness.mjs`): homepage, robots.txt, llms.txt, Shopify detection, mga uri ng schema.
3. Itinira ang mga store na kinumpirma ng platform detector na **Shopify** at nababasa ang homepage.
4. Ginawang pilot sample ang unang **100** store na kumpirmadong Shopify, ayon sa pagkakasunod ng mga kandidato.

Galing sa directory ang mga country tag, hindi kami ang humula ng market mula sa TLD. May ilang brand sa listahang iyon na nagbebenta sa ibang bansa; ituring ang “naka-tag bilang Hong Kong” bilang sampling frame, hindi patunay na lokal na tindahan lang ang bawat merchant.

::callout{type="warning" title="Mga limitasyon ng pilot"}
Hindi namin naisama ang lahat ng kandidato: may ilang host na nag-rate-limit o humarang sa mga automated fetch (HTTP 429). Ang pilot ay ang unang 100 Shopify store na nabasa namin nang buo, hindi random na pagpili mula sa lahat ng 12,000+ na store na naka-tag bilang Hong Kong sa index na iyon. Maaaring kumiling ang resulta sa mga store na tumutugon sa isang magalang na crawler.
::

## Ang mga resulta

### Mga crawler ng ChatGPT

| Bot | Pinapayagan | Naka-block |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

Kaya sa sample na ito na nabasa namin, **halos hindi kailanman pinapatay ang access ng ChatGPT search sa robots.txt**. Nasa ibang lugar ang natitirang puwang: kalidad ng content, mga citation, at kung talagang binabanggit ng mga assistant ang brand kapag may nagtanong. Iyan ang sinusukat ng buong AI visibility scan, hindi ng teknikal na pilot na ito.

### llms.txt

| Mayroon | Wala |
|---|---|
| 96 (96%) | 4 (4%) |

Ipinakita ng mga spot check na marami sa mga file ay Shopify-style na “**Agent Instructions**” para sa mga shopping agent (Shop skill / UCP), hindi llms.txt na isinulat mismo ng brand. Ayon sa depinisyon namin, totoong `/llms.txt` response pa rin iyon. Ibig sabihin din nito na ginagawa na ngayon ng mga default ng platform ang maraming trabahong dati ay nilalaktawan ng maliliit na merchant.

Hindi pa kinukumpirma ng lahat ng malalaking AI provider na ginagamit nila ang llms.txt sa pagsagot ng mga tanong. Ituring ang nawawalang file bilang murang ayusin, hindi patunay na invisible ka.

### Schema sa homepage

| May nakitang uri ng schema | Walang nakita |
|---|---|
| 93 (93%) | 7 (7%) |

Karamihan sa mga store ay may kahit Organization (o katulad) na JSON-LD na. Ang iilang walang schema sa homepage ang mas malinaw na teknikal na pagkukulang sa pilot na ito.

### Pinagsamang “mahina sa tatlo”

**0 sa 100** store ang nag-block sa OAI-SearchBot **at** walang llms.txt **at** walang schema. Halos hindi lumabas sa sample na ito ang nakakatakot na kombinasyon.

::bar-chart
---
title: "Bahagdan ng 100 store sa pilot na may bawat puwang"
unit: "%"
max: 100
items:
  - label: "Bina-block ang OAI-SearchBot"
    value: 0
  - label: "Bina-block ang GPTBot"
    value: 3
  - label: "Walang llms.txt"
    value: 4
  - label: "Walang schema sa homepage"
    value: 7
source: "AI-readiness pilot ng SEOExpress.ai, Disyembre 2026 (n=100 Shopify store)"
---
::

## Ano ang ibig sabihin nito para sa mga Shopify merchant

1. **Huwag ipagpalagay na robots.txt ang pangunahing problema mo sa ChatGPT.** Sa pilot na ito, bihira itong maging problema. I-verify pa rin gamit ang checker, dahil nagbabago ang mga default at app.
2. **I-check nang hiwalay ang GPTBot** kung mahalaga sa iyo ang pag-opt out sa training. Tatlong store ang nag-block dito habang bukas pa rin sa mga search crawler.
3. **Kumpirmahin ang schema sa mismong homepage**, hindi lang sa settings screen ng app. Pitong store ang walang schema na nakita namin.
4. **Laganap na ngayon ang llms.txt sa mas malalaking Shopify store**, kadalasan sa pamamagitan ng mga agent file ng platform. Kung wala ka nito, gumawa ng isa; kung pangkalahatan ang laman ng sa iyo, puwede mo pa ring pagandahin ang buod at mga link.
5. **Teknikal na kahandaan ≠ rekomendasyon.** Ang pagpayag sa mga crawler at paglalagay ng schema ay hindi garantiya na babanggitin ka ng ChatGPT. Sukatin ang mga pagbanggit gamit ang nakapirming listahan ng prompt o isang visibility scan.

## Paano i-check ang sarili mong store

- [robots.txt checker para sa AI crawler](/tools/robots-checker): GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot at iba pa
- [llms.txt generator](/tools/llms-txt-generator)
- [Schema markup generator](/tools/schema-generator)
- Dagdag na babasahin: [aling mga AI crawler ang papayagan](/learn/ai-crawlers-robots-txt), [paliwanag sa llms.txt](/learn/llms-txt-explained), [gabay sa schema markup](/learn/schema-markup-guide)

## Mga tala sa metodolohiya

- **Petsa ng crawl:** 16–17 Disyembre 2026 (UTC).
- **Reader:** parehong robots.txt logic ng libre naming checker (mga group rule at longest-match rule na RFC-style); Shopify detection mula sa HTML at mga header ng homepage (at DNS kung kailangan); schema mula sa JSON-LD at microdata ng homepage.
- **Walang OpenRouter at walang crawl ng buong site** sa pag-aaral na ito: mga signal lang sa antas ng homepage.
- **Reproducibility:** naka-freeze ang mga aggregate metric sa `research/ai-readiness-2026/summary.json` sa repo ng produkto. Hindi kami naglalathala ng lead list o mga email.

Plano naming palakihin ang sample hanggang mga ~500 store gamit ang parehong script at maglabas ng update kung magbago ang halo ng mga puwang.

## Buod

Para sa mga mamamahayag at operator na naghahanap ng primary source: **sa 100 nababasang Shopify store na naka-tag bilang Hong Kong na sinuri namin noong Disyembre 2026, 0% ang nag-block sa search crawler ng ChatGPT, 3% ang nag-block sa GPTBot, 4% ang walang llms.txt, at 7% ang walang schema sa homepage.** Ang kawili-wiling kuwento ay hindi gaanong “invisible ang lahat” kundi “tumataas ang pinakamababang antas sa Shopify, kaya lumilipat ang pagkakaiba sa content, mga citation at nasusukat na pagbanggit ng AI.”
