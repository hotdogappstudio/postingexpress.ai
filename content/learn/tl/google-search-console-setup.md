---
title: "Paano i-set up ang Google Search Console, hakbang-hakbang"
description: "Idagdag ang website mo sa Google Search Console, i-verify na sa iyo ito, i-submit ang sitemap at ipa-index ang mga page mo, sa Shopify, Wix o WordPress."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Ang Google Search Console ay libreng tool ng Google na nagpapakita kung aling mga search ang nagdadala ng mga tao sa website mo. Mga 15 minuto lang ang pag-set up nito."
  - "May apat na hakbang: idagdag ang website mo, patunayang ikaw ang may-ari nito, i-submit ang sitemap mo, at hilingin sa Google na i-index ang pinakamahahalaga mong page."
  - "Sa Shopify at Wix, nasa /sitemap.xml ang sitemap. Sa WordPress, nasa /wp-sitemap.xml ito, o nasa /sitemap_index.xml kapag SEO plugin ang gumagawa nito."
  - "Gawin ito bago mo i-connect ang Search Console sa PostingExpress.ai, at mag-sign in gamit ang parehong Google account, para mabasa namin ang totoo mong mga numero sa Google."
faq:
  - q: "Libre ba ang Google Search Console?"
    a: "Oo. Libre ito para sa kahit anong website, at Google account lang ang kailangan mo."
  - q: "Kailangan ko ba ng Search Console para lumabas ang website ko sa Google?"
    a: "Hindi. Kayang mahanap ng Google ang isang website kahit wala ito. Sa Search Console, makikita mo kung ano ang nahanap ng Google, masasabi mo sa Google kung nasaan ang sitemap mo, at mahihiling mong ma-index nang mas maaga ang isang page."
  - q: "Gaano katagal bago ako makakita ng mga numero?"
    a: "Ayon sa Google, nagsisimulang lumabas ang data ilang araw pagkatapos mong magdagdag ng website. Sa bagong website na kaunti pa ang bisita, baka kakaunti lang ang makita mo sa simula."
  - q: "Domain property ba o URL prefix property ang dapat kong piliin?"
    a: "Parehong gumagana sa PostingExpress.ai. Mas madaling i-verify ang URL prefix property sa Shopify, Wix at WordPress. Sakop naman ng Domain property ang lahat ng bersyon ng address mo, pero kailangan mong magdagdag ng record sa kumpanyang binilhan mo ng domain."
  - q: "Nasaan ang sitemap ko?"
    a: "Sa Shopify at Wix, idagdag ang /sitemap.xml sa dulo ng address ng website mo. Sa WordPress, subukan ang /wp-sitemap.xml, o ang /sitemap_index.xml kung gumagamit ka ng Yoast SEO o Rank Math."
  - q: "Ano ang ginagawa ng PostingExpress.ai sa Search Console ko?"
    a: "Binabasa lang nito ang mga numero mo: mga click, kung gaano ka kadalas ipinakita, at ang mga search at page na pinanggalingan ng mga iyon. Wala itong binabago kahit kailan sa Search Console mo."
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "Hindi sigurado kung ano ang nakikita ng Google sa website mo ngayon? I-paste ang link mo at kumuha ng libreng check."
  button: "I-check ang site ko nang libre"
translatedFrom: "3d81ed17df11b69b"
---

Ang **Google Search Console** ay libreng tool ng Google para sa mga may-ari ng website. Ipinapakita nito kung aling mga search ang nagdadala ng mga tao sa website mo, kung gaano kadalas lumalabas ang mga page mo sa Google, at kung may page na nahihirapang basahin ng Google. Sasamahan ka ng gabay na ito mula sa wala hanggang sa gumaganang setup sa apat na hakbang, at pagkatapos ay ipapakita nito kung paano ito i-connect sa PostingExpress.ai.

Kung tinanong ka ng dashboard mo ng “na-set up mo na ba ang Google Search Console?”, ito ang page na dapat mong sundan. Bumalik at pindutin ang I-connect kapag nasa huling hakbang ka na.

## Ano ang kailangan mo bago ka magsimula

| Kailangan mo | Bakit |
|---|---|
| Isang Google account | Nakakabit ang Search Console sa isang Google account. Sapat na ang libreng Gmail account. |
| Isang naka-publish na website | Hindi ma-verify ng Google ang website na nakatago sa likod ng password o ng page na “coming soon”. |
| Access sa admin ng website mo | Para mag-paste ng isang maikling linya ng code mula sa Google, o mag-install ng plugin. |
| Ang eksaktong address ng website mo | May `https://` at may `www` man o wala, kung paano ito lumalabas sa address bar ng browser. |

::callout{type="tip"}
Gamitin ang Google account na mananatili sa negosyo mo. Kung designer o agency ang magse-set up nito gamit ang sarili nilang account, hilingin sa kanilang idagdag ka bilang may-ari (owner) pagkatapos.
::

## Hakbang 1: Idagdag ang website mo bilang property

“Property” ang tawag ng Search Console sa bawat website.

::process-steps
---
items:
  - title: "Buksan ang Search Console"
    body: "Pumunta sa search.google.com/search-console at mag-sign in gamit ang Google account mo."
  - title: "Pindutin ang Add property"
    body: "Nasa listahan ito ng mga property sa kaliwang itaas. Sa unang beses mong mag-sign in, ipinapakita agad ng Google ang form."
  - title: "Pumili ng uri ng property"
    body: "Dalawa ang iniaalok ng Google: Domain at URL prefix. Tutulungan ka ng table sa ibaba na pumili."
  - title: "I-type ang address ng website mo"
    body: "Para sa URL prefix, i-type ang buong address na may https://. Para sa Domain, pangalan lang ang i-type, gaya ng example.com."
  - title: "Pindutin ang Continue"
    body: "Ipapakita na ng Google ang mga paraan para patunayang sa iyo ang website. Iyon ang hakbang 2."
---
::

| | URL prefix | Domain |
|---|---|---|
| **Ano ang ita-type mo** | `https://www.example.com` | `example.com` |
| **Ano ang sakop nito** | Mga address lang na eksaktong ganoon ang simula | Lahat ng bersyon: may `www` at wala, `http` at `https` |
| **Paano mag-verify** | Maraming paraan, kasama ang isang linya ng code sa website mo | Record lang sa kumpanyang binilhan mo ng domain |
| **Pinakabagay para sa** | Mga may-ari ng Shopify, Wix at WordPress site na gusto ng mabilis na paraan | Mga may-aring kayang baguhin ang settings ng domain nila |

Parehong gumagana ang dalawang uri sa PostingExpress.ai. Kung hindi ka sigurado, piliin ang URL prefix at i-type ang address nang eksakto kung paano ito ipinapakita ng browser mo kapag binuksan mo ang home page mo.

## Hakbang 2: Patunayang sa iyo ang website

Kailangan ng Google ng patunay bago nito ipakita sa iyo ang mga numero ng isang website. Kung paano mo ito ibibigay ay depende sa kung anong platform ang gamit ng website mo.

### Shopify

Dapat bukas muna sa publiko ang store mo: hindi ma-verify ng Google ang store na humihingi pa ng password sa mga bisita.

::process-steps
---
items:
  - title: "Kopyahin ang HTML tag"
    body: "Sa verification screen ng Google para sa URL prefix property, buksan ang HTML tag at pindutin ang Copy. Iwanang bukas ang page na ito."
  - title: "Buksan ang code ng theme mo"
    body: "Sa Shopify admin mo, pumunta sa Online Store. Sa tabi ng theme mo, buksan ang menu at piliin ang Edit code."
  - title: "I-paste ang tag"
    body: "Sa folder na Layout, buksan ang theme.liquid. I-paste ang tag sa isang bakanteng linya sa ilalim mismo ng opening na head tag, at pindutin ang Save."
  - title: "Pindutin ang Verify"
    body: "Bumalik sa Search Console at pindutin ang Verify. Kung magpakita ng error ang Google, maghintay ng 15 minuto at pindutin ulit ang Verify."
---
::

### Wix

Kailangan ng Wix ng Premium plan at ng naka-connect na sarili mong domain bago ma-verify sa Google ang isang website.

- **Ang mabilis na paraan:** sa Wix dashboard mo, buksan ang SEO Setup Checklist, tapusin ang unang hakbang nito at pindutin ang **Connect to Google**. Ang Wix na ang magdadagdag ng website mo sa Search Console at magsa-submit ng sitemap mo, kaya puwede mo nang laktawan ang hakbang 3.
- **Mano-mano:** sa verification screen ng Google para sa URL prefix property, buksan ang **HTML tag** at kopyahin ang tag. Sa Wix dashboard mo, buksan ang **SEO & GEO**, mag-scroll papunta sa **Tools and settings**, piliin ang **Site Verification**, buksan ang **Google Search Console**, i-paste ang tag at pindutin ang **Save**. Bumalik sa Search Console at pindutin ang **Verify**.

### WordPress

- **Ang mabilis na paraan:** i-install ang libreng plugin na **Site Kit by Google** (Plugins, tapos Add New, tapos i-search ang Site Kit). Buksan ang Site Kit, pindutin ang **Sign in with Google** at sundin ang mga hakbang. Ito na ang magpapatunay na sa iyo ang website at magdadagdag nito sa Search Console para sa iyo.
- **Mano-mano:** sa verification screen ng Google para sa URL prefix property, buksan ang **HTML tag** at kopyahin ang tag. Karamihan ng SEO plugin, kasama ang Yoast SEO at Rank Math, ay may box sa settings nila para sa Google verification code. I-paste ito roon, i-save, tapos pindutin ang **Verify** sa Search Console.

### Iba pang website

Kung kaya mong i-edit ang code ng home page mo, magdagdag ng URL prefix property at buksan ang HTML tag: i-paste ang tag sa loob ng head section ng home page, i-publish, at pindutin ang Verify.

Kung hindi, piliin ang Domain property. Bibigyan ka ng Google ng maikling text na tinatawag na TXT record. Mag-log in sa kumpanyang binilhan mo ng domain, idagdag ang record sa DNS settings ng domain, at pindutin ang Verify. Ayon sa Google, puwedeng abutin ng dalawa o tatlong araw bago makita ang bagong record, kaya subukan ulit kinabukasan kung hindi ito gumana.

::callout{type="warning"}
Huwag alisin ang tag o ang record pagkatapos mong ma-verify. Paminsan-minsan itong chine-check ulit ng Google, at mawawalan ka ng access kapag wala na ito.
::

## Hakbang 3: I-submit ang sitemap mo

Ang sitemap ay file na naglilista ng mga page ng website mo. Ang pag-submit nito ay pagsasabi lang sa Google kung nasaan ang file na iyon. Wala kang ia-upload.

### Hanapin ang address ng sitemap mo

| Platform ng website mo | Karaniwang nasaan ang sitemap |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress, walang SEO plugin | `/wp-sitemap.xml` |
| WordPress, may Yoast SEO o Rank Math | `/sitemap_index.xml` |
| Iba pa | Subukan muna ang `/sitemap.xml` |

Idugtong ang dulong iyon sa address ng website mo at buksan ito sa browser mo, halimbawa `https://www.example.com/sitemap.xml`. Kapag listahan ng mga link ang nakita mo, iyon na ang sitemap mo.

Hindi pa rin sigurado? I-check ang website mo sa libre naming [robots.txt checker para sa AI crawler](/tools/robots-checker). Kapag binabanggit ng website mo ang sitemap nito, ipinapakita ng resulta ang address sa ilalim ng “Mga nakalistang sitemap”.

### I-submit ito

::process-steps
---
items:
  - title: "Buksan ang Sitemaps"
    body: "Sa Search Console, piliin ang Sitemaps sa menu sa kaliwa, sa ilalim ng Indexing."
  - title: "I-type ang address ng sitemap"
    body: "Sa box na Add a new sitemap, i-type ang dulong nahanap mo, halimbawa sitemap.xml. Ang Google na ang maglalagay ng simula ng address para sa iyo."
  - title: "Pindutin ang Submit"
    body: "Lalabas ang sitemap sa listahan sa ibaba. Magiging Success ang status nito kapag nabasa na ito ng Google, na puwedeng abutin ng ilang araw."
---
::

Isang beses mo lang itong gagawin. Kusang ina-update ng Shopify, Wix at WordPress ang sitemap kapag nagdagdag ka ng page, produkto o blog post.

## Hakbang 4: Hilingin sa Google na i-index ang mahahalaga mong page

Sinasabi ng sitemap sa Google kung ano-ano ang mayroon. Sa URL Inspection tool naman, puwede mong i-check ang isang page at hilingin sa Google na bisitahin ito agad. Gamitin ito para sa home page mo at sa ilang pinakamahalagang page, hindi sa bawat page.

::process-steps
---
items:
  - title: "I-paste ang address ng isang page"
    body: "I-paste ang buong address ng page sa search bar sa itaas ng Search Console at pindutin ang Enter."
  - title: "Basahin ang resulta"
    body: "Sasagot ang Google ng URL is on Google, o ng URL is not on Google kasama ang dahilan."
  - title: "Pindutin ang Request indexing"
    body: "Idadagdag ng Google ang page sa pila nito. Ayon sa Google, puwedeng abutin ng isa o dalawang linggo ang pag-index, at ang request ay hindi pangako na lalabas ang page."
---
::

Ulitin ito tuwing magpa-publish ka ng mahalagang bagong page o kapag malaki ang binago mo sa isang page.

## Hakbang 5: I-connect ang Search Console sa PostingExpress.ai

Ngayon, may mababasa na ang dashboard.

1. Sa PostingExpress.ai dashboard mo, pindutin ang **I-connect ang Search Console** sa mga hakbang sa pag-set up, o ang **I-connect** sa page na Mga integration.
2. Piliin ang parehong Google account na ginamit mo sa hakbang 1.
3. Sa permission screen ng Google, panatilihing naka-check ang box na Search Console at pindutin ang **Continue**.

Binabasa lang namin ang mga numero mo. Wala kaming binabago kahit kailan sa Search Console mo. Kung gusto mong malaman kung anong impormasyon ang kinokolekta namin mula sa iyo, [i-click dito](/privacy).

**Nasa ibang Google account ba ang property?** Buksan ang Search Console gamit ang account na may-ari nito, pumunta sa **Settings**, tapos sa **Users and permissions**, pindutin ang **Add user** at i-type ang email address ng Google account na ikino-connect mo sa PostingExpress.ai. Sapat na ang permission na Restricted, dahil nagbabasa lang kami.

## Ano ang aasahan pagkatapos

| Kailan | Ano ang makikita mo |
|---|---|
| Sa araw ding iyon | May property na at verified na ito. Wala pang laman ang mga report. |
| Pagkalipas ng ilang araw | Lalabas ang mga unang click at impressions sa Performance report ng Search Console. |
| Araw-araw pagkatapos noon | Karaniwang mga 2 araw na huli ang mga numero ng Search Console, kaya sa makalawa pa lalabas ang mga pagbisita ngayong araw. |
| Sa PostingExpress.ai | Ipinapakita ng page na Home at ng page na Traffic at mga kakumpitensya ang huling 28 araw: mga click, impressions, mga top search at mga top page. |

## Kapag may nagkaproblema

| Problema | Malamang na dahilan | Ano ang gagawin |
|---|---|---|
| Hindi pumapasa ang verification | Wala pa ang tag sa live na home page, o nakatago ang website sa likod ng password | I-publish ang website, maghintay ng 15 minuto, pindutin ulit ang Verify |
| “Couldn't fetch” ang sinasabi ng sitemap | Mali ang address, o bina-block ng website ang Google | Buksan ang address ng sitemap sa browser mo. Kung bumukas ito, maghintay ng ilang araw: kusang susubok ulit ang Google |
| Ayaw kang payagan ng page na Sitemaps na mag-submit | User ka lang ng property, hindi may-ari | Hilingin sa isang may-ari na i-submit ito, o na gawin kang may-ari |
| Sinasabi ng PostingExpress.ai na wala sa Search Console ang website mo | Ibang Google account ang na-connect mo, hindi ang may-ari ng property | Mag-connect ulit gamit ang tamang account, o idagdag ang account mo sa Users and permissions |
| Naka-set up na ang lahat pero zero ang mga numero | Bago pa ang website, o hindi pa ito ipinapakita ng Google sa kahit anong search | Bigyan ito ng ilang linggo, at ituloy ang pag-publish ng mga kapaki-pakinabang na page |

## Ang checklist mo sa pag-set up

::checklist
---
title: "Google Search Console, naka-set up na"
items:
  - "Naidagdag na ang website ko bilang property at verified na ang nakalagay."
  - "Nandoon pa rin ang verification tag o record."
  - "Na-submit na ang sitemap ko at Success ang status nito."
  - "Hiniling ko na sa Google na i-index ang home page ko at ang pinakamahahalaga kong page."
  - "Naka-connect na ang Search Console sa PostingExpress.ai gamit ang parehong Google account."
---
::

## Mga susunod na hakbang

Ipinapakita ng Search Console ang mga pagbisitang galing sa Google. Para makita ang bawat pagbisita, kasama ang mga ipinapadala sa iyo ng mga AI assistant, [i-set up din ang Google Analytics 4](/learn/google-analytics-4-setup). Para maintindihan ang ibig sabihin ng mga numero, basahin ang [Ano ang SEO?](/learn/what-is-seo). Hindi ka pa gumagamit ng PostingExpress.ai? Ipinapakita ng [libreng website check](/free-check) kung paano nakikita ng Google at ng mga AI assistant ang site mo ngayon.
