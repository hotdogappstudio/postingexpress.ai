---
title: "Gabay sa schema markup: structured data para sa Google at AI"
description: "Ano ang schema markup (JSON-LD), aling type ang gagamitin sa negosyo, produkto, FAQ o article, mga halimbawang puwedeng i-copy-paste, at paano i-test ito."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:5", "platform:4"]
takeaways:
  - "Ang schema markup ay isang block ng code na naglalahad ng impormasyon tungkol sa isang page gamit ang iisang bokabularyo (schema.org) para hindi na kailangang manghula ng mga machine."
  - "JSON-LD ang format na inirerekomenda ng Google. Ipe-paste mo ito sa page at hindi nito binabago ang itsura ng page."
  - "Magsimula sa Organization o LocalBusiness, saka Product, Article at BreadcrumbList. I-mark up lang ang nakikita sa page."
  - "Hindi ginagarantiya ng schema ang rich results o ang pagbanggit ng AI. Ipinapakita na lang ngayon ng Google ang ilang type, tulad ng FAQ at HowTo, sa limitadong mga kaso."
faq:
  - q: "Kailangan ko ba ng developer para magdagdag ng schema?"
    a: "Hindi naman kailangan. Puwede mong i-generate ang code gamit ang libre naming schema generator at i-paste ito sa page mo o sa custom code field ng platform mo. Kaya rin itong idagdag ng mga SEO plugin sa WordPress at ng mga app sa Shopify."
  - q: "Napapaganda ba ng schema ang ranking?"
    a: "Sinabi na ng Google na hindi direktang ranking factor ang structured data, pero tinutulungan nito ang Google na maintindihan ang mga page at puwede ka nitong gawing kwalipikado para sa rich results. Binibigyan din nito ang mga AI system ng mas malinis na impormasyong mababasa."
  - q: "Puwede ba akong magdagdag ng schema para sa mga bagay na wala sa page?"
    a: "Hindi. Hinihingi ng mga guideline ng Google na tugma ang markup sa nakikitang content. Puwedeng humantong sa manual action ang pag-mark up ng nakatago o maling impormasyon."
  - q: "Aling type ang pinakamainam para sa lokal na negosyo?"
    a: "Gamitin ang LocalBusiness o isang mas tiyak na subtype tulad ng Restaurant, Dentist o Store, kasama ang address, telepono, oras ng pagbubukas at website mo."
  - q: "Paano ko ite-test ang schema?"
    a: "Gamitin ang Rich Results Test ng Google para malaman kung kwalipikado ka sa rich results, at ang Schema Markup Validator sa validator.schema.org para sa pangkalahatang syntax."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "what-is-seo"]
cta:
  text: "Hindi sigurado kung alin sa mga page mo ang walang schema? Magpatakbo ng libreng site check."
  button: "I-check ang site ko nang libre"
translatedFrom: "833ef0b54e9a8263"
---

Ang **schema markup**, na tinatawag ding structured data, ay isang maliit na block ng code na naglalarawan ng impormasyon sa isang page (sino ka, ano ang ibinebenta mo, oras ng pagbubukas mo, mga presyo mo, mga tanong na sinasagot mo) gamit ang bokabularyong pareho ang gamit ng mga search engine at AI system. Tinatawag na schema.org ang bokabularyong ito, at ang inirerekomendang format ay **JSON-LD**.

Kapag walang schema, kailangang hulaan ng machine mula sa text mo na ang “Bukas Lun hanggang Biy 9 hanggang 6” ay oras ng pagbubukas. Kapag may schema, direkta mo itong sinasabi.

## Bakit ito mahalaga para sa SEO at GEO

| Benepisyo | Paano nakakatulong ang schema |
|---|---|
| **Pag-unawa** | Nababasa ng mga search engine at AI system ang impormasyon mo nang hindi nanghuhula |
| **Rich results** | May ilang type na ginagawang kwalipikado ang resulta mo para sa mas pinagandang display, tulad ng presyo at rating ng produkto |
| **Linaw ng entity** | Ikinokonekta ang mga page mo sa iisang negosyo o tao, na sumusuporta sa mga rekomendasyon ng AI |
| **Pagkakapare-pareho** | Iisang malinaw at structured na batayan ng tamang impormasyon para sa pangalan, address, telepono at mga URL |

Hindi magic ang schema. Sinabi na ng Google na hindi direktang ranking factor ang structured data, at walang markup na gumagarantiya ng rich result o pagbanggit ng AI.

## Ano ang itsura nito

Ito ang JSON-LD para sa isang lokal na negosyo. Nasa loob ito ng script tag sa page at hindi nakikita ng mga bisita.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "CafeOrCoffeeShop",
  "name": "Blue Door Cafe",
  "url": "https://bluedoor.example",
  "telephone": "+852 1234 5678",
  "priceRange": "$$",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "12 Example Street",
    "addressLocality": "Mong Kok",
    "addressRegion": "Kowloon",
    "addressCountry": "HK"
  },
  "openingHours": ["Mo-Su 08:00-18:00"]
}
</script>
```

Puwede mo itong gawin nang hindi nagsusulat ng code gamit ang [libreng schema generator](/tools/schema-generator).

## Aling type ang gagamitin

| Ang page mo | Schema type | Mga pangunahing property |
|---|---|---|
| Buong kumpanya | `Organization` | pangalan, URL, logo, contact point, mga social profile |
| Lokal na negosyo | `LocalBusiness` o isang subtype | address, telepono, oras ng pagbubukas, saklaw ng presyo |
| Page ng produkto | `Product` + `Offer` | pangalan, larawan, brand, presyo, currency, availability, mga review |
| Blog post o gabay | `Article` (o `BlogPosting`) | headline, may-akda, datePublished, dateModified, larawan |
| Page na may Q&A | `FAQPage` | mga tanong at mga tinanggap na sagot |
| Navigation trail | `BreadcrumbList` | posisyon, pangalan, URL ng bawat level |
| Tao (may-akda) | `Person` | pangalan, titulo sa trabaho, mga link ng profile |
| Event | `Event` | pangalan, petsa ng simula, lokasyon, mga offer |
| Recipe, kurso, video | `Recipe`, `Course`, `VideoObject` | mga detalyeng partikular sa type |

## Tatlong paraan ng pagsulat ng schema

| Format | Ano ito | Ang tingin namin |
|---|---|---|
| **JSON-LD** | Hiwalay na script block, nakabukod sa layout ng page mo | Inirerekomenda ng Google; pinakamadaling isulat, i-test at i-maintain |
| **Microdata** | Mga attribute na idinadagdag sa loob ng mga nakikita mong HTML tag | Gumagana, pero nakahalo sa design ng page at mahirap i-maintain |
| **RDFa** | Isa pang format na nakabatay sa attribute | Bihirang ito ang tamang piliin para sa maliit na site |

## Aling schema ang uunahin? Naka-rank para sa maliliit na negosyo

Magsimula sa itaas at huminto kapag wala ka nang page na babagay. Ang mga score ay editorial na pagtatasa namin sa halaga para sa karaniwang site ng maliit na negosyo.

::ranking-table
---
title: "Mga schema type na sulit unahing idagdag (editorial na pagtatasa)"
scoreLabel: "Prayoridad"
headers: ["Pinakabagay para sa", "Effort", "Pangunahing benepisyo"]
rows:
  - name: "LocalBusiness (o isang tiyak na subtype)"
    score: 94
    cells: ["Mga tindahan, klinika, restaurant, serbisyo", "Mababa", "Malinaw na pangalan, address, telepono, oras para sa search at AI"]
  - name: "Organization"
    score: 88
    cells: ["Bawat negosyo", "Mababa", "Iisang malinaw na pagkakakilanlan: pangalan, logo, mga profile"]
  - name: "Product na may Offer"
    score: 84
    cells: ["Mga online store", "Katamtaman", "Presyo, availability at mga rating na nababasa ng mga machine"]
  - name: "BreadcrumbList"
    score: 70
    cells: ["Mga site na may ilang level", "Mababa", "Mas malinis na path na ipinapakita sa mga resulta"]
  - name: "Article"
    score: 64
    cells: ["Mga blog at gabay", "Mababa", "Malinaw na nakasaad ang may-akda at mga petsa"]
  - name: "FAQPage"
    score: 58
    cells: ["Mga page na may totoong tanong at sagot", "Mababa", "Inilalarawan ang mga tanong at sagot sa mga machine (limitado ang rich result)"]
  - name: "Person (may-akda)"
    score: 52
    cells: ["Content na pinangungunahan ng eksperto", "Mababa", "Sumusuporta sa tiwala at linaw ng entity"]
note: "Kapani-paniwala ang mga benepisyo para sa mga sagot ng AI pero walang provider na nagkumpirma nito. Nakadepende ang halaga para sa search sa kasalukuyang suporta ng Google sa rich results."
---
::

## Halimbawa para sa produkto

Ganito puwedeng ilarawan ng isang online store ang isang produkto. Dapat tugma ang bawat value sa nakikita ng mga bisita sa page.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Handmade ceramic mug, 350 ml",
  "image": "https://shop.example/images/mug.jpg",
  "brand": { "@type": "Brand", "name": "Example Studio" },
  "offers": {
    "@type": "Offer",
    "price": "180.00",
    "priceCurrency": "HKD",
    "availability": "https://schema.org/InStock",
    "url": "https://shop.example/products/ceramic-mug"
  }
}
</script>
```

## Ano ang isasama, ayon sa uri ng page

| Uri ng page | Laging isama | Isama kapag mayroon ka | Huwag isama maliban kung totoo |
|---|---|---|---|
| **Homepage** | Pangalan, URL, logo ng Organization | Mga link ng social profile, contact point | Mga award at rating na hindi mo maipapakita |
| **Contact o location page** | Pangalan, address, telepono ng LocalBusiness | Oras ng pagbubukas, saklaw ng presyo, link ng mapa | Mga lugar ng serbisyo na hindi mo talaga naaabot |
| **Page ng produkto** | Pangalan at larawan ng Product, presyo at currency ng Offer | Brand, SKU, availability, mga review | Mga rating ng review na hindi nakikita sa page |
| **Gabay o blog post** | Headline, mga petsa, may-akda ng Article | Larawan, publisher | Mga may-akdang hindi naman sumulat nito |
| **Seksyon ng FAQ** | Text ng tanong at sagot, eksaktong gaya ng ipinapakita | Link papunta sa seksyon ng page | Mga tanong na nakatago sa mga bisita |

## Ano pa ang ipinapakita ng Google

Binabago ng Google kung aling rich results ang ipinapakita nito. Dalawang karaniwang halimbawa:

| Type | Status (tingnan ang kasalukuyang dokumentasyon ng Google) |
|---|---|
| FAQ rich results | Mula Agosto 2023, ipinapakita lang para sa mga kilala at may awtoridad na site ng gobyerno at kalusugan |
| HowTo rich results | Inalis sa Google Search noong Setyembre 2023 |
| Product, Review snippets, Breadcrumb, Article | Sinusuportahan pa rin sa maraming kaso |

Kahit hindi ipinapakita ang rich result, inilalarawan pa rin ng tamang markup ang content mo sa mga machine, at nananatiling kapaki-pakinabang ang nakikitang FAQ at mga hakbang sa page para sa mga mambabasa at sa mga AI system na nagbabasa ng page.

## Pitong panuntunan para sa mahusay na markup

::checklist
---
title: "Mga panuntunan sa schema"
items:
  - "I-mark up lang ang nakikita ng mga bisita sa page na iyon."
  - "Gamitin ang pinakatiyak na type na babagay (Dentist sa halip na LocalBusiness)."
  - "Punan ang mga required at inirerekomendang property para sa type, at huwag nang isama ang hindi mo alam sa halip na manghula."
  - "Panatilihing kapareho ng nasa page at ng iba mong listing ang mga value (pangalan, address, telepono, mga presyo)."
  - "Gumamit ng mga absolute URL, at mga petsang ISO (2026-12-08)."
  - "Panatilihin itong updated kapag nagbago ang mga presyo, oras o stock."
  - "I-validate bago at pagkatapos mag-publish."
---
::

## Mga karaniwang pagkakamali

| Pagkakamali | Bakit ito problema | Solusyon |
|---|---|---|
| Pag-mark up ng content na wala sa page | Labag sa mga guideline; may panganib ng manual action | Ilarawan lang ang nakikitang content |
| Peke o sariling-sulat na rating ng review | Nakakalinlang at labag sa mga guideline | Gumamit lang ng totoo at nakikitang mga review |
| Hindi tugmang mga presyo o oras | Nililito ang mga machine at mga customer | I-generate ang schema mula sa parehong data na gamit ng page |
| Mga duplicate na block na nagkakasalungat | Parehong puwedeng magdagdag ng schema ang mga plugin at theme | Magpanatili ng iisang source sa bawat type; i-check ang page source |
| Invalid na JSON (kulang na comma o quote) | Binabalewala ang buong block | I-validate gamit ang Schema Markup Validator |

## Paano ito idagdag

| Platform | Mga opsyon |
|---|---|
| Kahit anong site | I-paste ang script block sa head o body ng page, o sa isang field na “custom code” |
| WordPress | Isang SEO plugin tulad ng Yoast SEO o Rank Math, o isang plugin para sa header at footer code |
| Shopify | Maraming theme ang may kasama nang product schema; para sa dagdag pa, i-edit ang theme o gumamit ng app |
| Wix | Gamitin ang mga opsyon sa structured data ng SEO tools o ang custom code, depende sa plan |

## Paano mag-test

::process-steps
---
title: "Mag-test sa tatlong hakbang"
items:
  - title: "Rich Results Test"
    body: "I-paste ang URL o code ng page mo sa Rich Results Test ng Google para makita kung saang rich results ito kwalipikado at kung may mga error."
  - title: "Schema Markup Validator"
    body: "Sinusuri ng validator.schema.org ang syntax at bokabularyo ng kahit anong schema type, hindi lang ang mga para sa Google."
  - title: "Search Console"
    body: "Pagkatapos i-crawl ng Google ang mga page mo, ipinapakita ng mga Enhancements report ang mga error at warning sa buong site."
---
::

## Schema at mga sagot ng AI: ang alam natin at ang hindi

Madalas ilarawan ang schema markup bilang shortcut papasok sa mga sagot ng AI. Sa totoo lang, hindi ganoon kalaki ang epekto nito, at mabuting malinaw ito sa iyo bago ka maglaan ng oras.

**Ang tiyak.** Dahil sa structured data, nagiging malinaw at walang pag-aalinlangan ang impormasyon sa isang page para sa anumang machine na nagbabasa nito. Makukumpirma ng search engine na presyo ang isang numero at oras ng pagbubukas ang isang petsa. Nababawasan nito ang mga pagkakamali kapag ipinapakita ang impormasyon mo sa mga mapa, rich results at knowledge panel, na madalas pagkunan ng mga AI product.

**Ang kapani-paniwala pero hindi pa kumpirmado.** Text ng page ang unang binabasa ng mga AI assistant, at walang provider na naglathala na pinapataas ng structured data ang tsansang mabanggit sa isang sagot. Ang dahilan para idagdag ito ay mas madaling hanguin at i-cross-check sa ibang source ang malinaw at pare-parehong impormasyon. Ituring itong isang murang dagdag na tulong, hindi isang paraang sapat na nang mag-isa.

**Ang hindi totoo.** Hindi napapa-rank ng markup ang mahinang page, hindi ito makakapagdagdag ng impormasyong wala sa page, at puwedeng humantong sa penalty ang mga imbentong rating. Kung manipis o magkakasalungat ang laman ng nakikitang page, hindi ito maisasalba ng perpektong schema.

Ang praktikal na konklusyon: isulat muna nang malinaw ang text ng page at saka magdagdag ng schema para kumpirmahin ito, para pareho ang sinasabi ng dalawa. Ginagawa ng libre naming generator ang mga pinakakaraniwang block, at tinutukoy ng aming site check ang mga page na wala nito.

## Routine na may limang hakbang para sa maliit na site

1. **Ilista ang mga uri ng page mo.** Karamihan ng maliliit na site ay may homepage, contact o location page, iilang page ng serbisyo o produkto, at ilang gabay.
2. **Itugma ang bawat uri sa isang schema type** gamit ang table sa itaas, simula sa mga row na pinakamataas ang prayoridad.
3. **I-generate ang code** gamit ang [libreng schema generator](/tools/schema-generator), o hayaang ang SEO plugin o theme mo ang gumawa nito. Punan ang bawat field mula sa mismong page para magtugma ang mga value.
4. **Mag-test sa dalawang paraan.** Patakbuhin ang Rich Results Test para sa mga feature ng Google at ang Schema Markup Validator para sa pangkalahatang syntax. Ayusin muna ang mga error, saka ang mga warning na may kinalaman sa iyo.
5. **Maglagay ng paalala sa kalendaryo.** I-review ang mga presyo, oras at stock tuwing nagbabago ang mga ito, at magpatakbo ng buong check kada quarter.

## Mga susunod na hakbang

I-generate ang una mong block gamit ang [libreng schema generator](/tools/schema-generator), saka basahin kung [paano pinipili ng mga AI assistant kung sino ang irerekomenda](/learn/how-ai-assistants-choose-who-to-recommend) para makita kung saan pumapasok ang structured na impormasyon. Hindi sigurado kung alin sa mga page mo ang walang schema? Tinitingnan ng [libreng website check](/free-check) ang buong site mo at sinasabi ito sa iyo.
