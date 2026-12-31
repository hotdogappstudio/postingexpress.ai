---
title: "Paano i-set up ang Google Analytics 4, hakbang-hakbang"
description: "Gumawa ng Google Analytics 4 property at data stream ng website mo, i-install ang tag sa Shopify, Wix o WordPress, at i-check kung nabibilang ang bisita."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 7
paths: ["platform:7"]
takeaways:
  - "Ang Google Analytics 4 (GA4) ay libreng tool ng Google na nagbibilang ng bawat pagbisita sa website mo at nagpapakita kung saan galing ang bawat isa."
  - "May apat na hakbang: gumawa ng property, idagdag ang website mo bilang web data stream, i-install ang Google tag, at i-check ang Realtime report."
  - "Nagbibilang lang ang Analytics ng mga pagbisita mula sa araw na na-install ang tag. Wala itong maipapakita mula sa mga naunang araw, kaya i-set up ito nang maaga."
  - "I-type nang eksakto ang address ng website mo kapag ginawa mo ang data stream: sa address na iyon hinahanap ng PostingExpress.ai ang property mo."
faq:
  - q: "Libre ba ang Google Analytics 4?"
    a: "Oo. Libre ang standard na bersyon, at iyon lang ang kailangan ng isang maliit na negosyo."
  - q: "Ano ang pagkakaiba ng Search Console at Analytics?"
    a: "Ipinapakita ng Search Console ang nangyayari sa Google bago ang click: aling mga search ang nagpakita sa website mo. Ipinapakita naman ng Analytics ang nangyayari pagkatapos: bawat pagbisita, mula sa Google, social media, mga AI assistant, email at kahit saan pa."
  - q: "Ano ang Measurement ID?"
    a: "Ito ang code ng web data stream mo. Nagsisimula ito sa G- at ito ang ipe-paste mo sa Shopify, Wix o sa isang WordPress plugin para maipadala nila ang mga pagbisita sa property mo."
  - q: "Gaano kabilis ako makakakita ng mga pagbisita?"
    a: "Ayon sa Google, puwedeng abutin ng hanggang 30 minuto bago magsimula ang pagkolekta ng data. Sa Realtime report, lumalabas ang mga pagbisita sa loob ng ilang minuto, at puwedeng abutin ng 24 hanggang 48 oras ang mga buong report."
  - q: "Makikita ko ba ang mga pagbisita bago ko na-install ang tag?"
    a: "Hindi. Nagsisimulang magbilang ang Analytics sa araw na na-install ang tag."
  - q: "Ano ang ginagawa ng PostingExpress.ai sa Analytics ko?"
    a: "Binabasa lang nito ang mga numero mo: mga pagbisita, kung saan galing ang mga ito, at kung ilan ang galing sa mga AI assistant gaya ng ChatGPT at Perplexity. Wala itong binabago kahit kailan sa Analytics mo."
related: ["google-search-console-setup", "measure-ai-visibility", "what-is-seo", "seo-vs-geo"]
cta:
  text: "Gusto mong malaman kung ano ang itsura ng website mo sa Google at sa mga AI assistant ngayon? I-paste ang link mo at kumuha ng libreng check."
  button: "I-check ang site ko nang libre"
translatedFrom: "d16e692037b40dd3"
---

Ang **Google Analytics 4**, o GA4, ay libreng tool ng Google na nagbibilang ng mga pagbisita sa website mo at nagpapakita kung saan galing ang bawat isa: Google, social media, email, o AI assistant gaya ng ChatGPT. Sasamahan ka ng gabay na ito mula sa wala hanggang sa gumaganang setup sa apat na hakbang, at pagkatapos ay ipapakita nito kung paano ito i-connect sa PostingExpress.ai.

Kung tinanong ka ng dashboard mo ng “na-set up mo na ba ang Google Analytics 4?”, ito ang page na dapat mong sundan. Bumalik at pindutin ang I-connect kapag nasa huling hakbang ka na.

## Search Console o Analytics: alin ang kailangan ko?

Pareho. Magkaibang tanong ang sinasagot nila, at isang Google sign-in lang ang kailangan para ma-connect ang dalawa sa PostingExpress.ai.

| | Google Search Console | Google Analytics 4 |
|---|---|---|
| **Ano ang binibilang nito** | Mga search sa Google na nagpakita sa website mo | Bawat pagbisita sa website mo, saan man galing |
| **Nagpapakita ng mga pagbisita mula sa mga AI assistant** | Hindi | Oo |
| **Kailangan ng code sa website mo** | Isang beses lang, para patunayang sa iyo ito | Oo, ang Google tag sa bawat page |
| **Kailan nagsisimulang magbilang** | Kapag idinagdag mo rito ang website mo | Kapag na-install na ang tag |

Kung hindi mo pa nase-set up ang Search Console, sundin din ang [gabay namin sa Search Console](/learn/google-search-console-setup).

## Ano ang kailangan mo bago ka magsimula

| Kailangan mo | Bakit |
|---|---|
| Isang Google account | Nakakabit ang Analytics sa isang Google account. Kung kaya, gamitin ang parehong account na gamit mo sa Search Console. |
| Isang naka-publish na website | Walang mabibilang na pagbisita ang tag na nasa nakatagong website. |
| Access sa admin ng website mo | Para i-paste ang Measurement ID mo, o mag-install ng plugin. |
| Ang eksaktong address ng website mo | Ilalagay ito sa data stream sa hakbang 2. |

## Hakbang 1: Gumawa ng account at property

Sa Analytics, ang “account” ay ang negosyo mo at ang “property” ay isang website.

::process-steps
---
items:
  - title: "Buksan ang Google Analytics"
    body: "Pumunta sa analytics.google.com at mag-sign in. Sa unang beses, pindutin ang Start measuring. Kung may account ka na, buksan ang Admin, pindutin ang Create at piliin ang Property."
  - title: "Pangalanan ang account"
    body: "Gamitin ang pangalan ng negosyo mo. Hayaan na lang ang mga box ng data sharing, o alisin ang check sa mga ayaw mo. Laktawan ito kung may account ka na."
  - title: "Pangalanan ang property"
    body: "Gamitin ang pangalan ng website mo. Piliin ang time zone at currency mo: susundin ng mga report ang time zone na pipiliin mo rito."
  - title: "Ilarawan ang negosyo mo"
    body: "Piliin ang industriya at laki ng negosyo mo, tapos kung saan mo gustong gamitin ang Analytics. Binabago lang nito kung aling mga report ang unang ipapakita ng Google."
  - title: "Pindutin ang Create"
    body: "Tanggapin ang terms ng Google. Pagkatapos, hihilingin ng Google na magdagdag ka ng data stream, na siyang hakbang 2."
---
::

## Hakbang 2: Idagdag ang website mo bilang web data stream

Ang data stream ay ang pinanggagalingan ng mga pagbisita. Para sa website, web stream ito.

::process-steps
---
items:
  - title: "Piliin ang Web"
    body: "Ang iniaalok ng Google ay iOS app, Android app at Web. Piliin ang Web."
  - title: "I-type ang address ng website mo"
    body: "I-type ang address na ginagamit ng mga bisita mo, halimbawa www.example.com, at bigyan ng pangalan ang stream, gaya ng Website ko."
  - title: "Iwanang naka-on ang Enhanced measurement"
    body: "Binibilang na nito para sa iyo ang mga page view, pag-scroll at pag-click sa mga link palabas ng site mo, nang wala ka nang kailangang i-set up pa."
  - title: "Pindutin ang Create stream"
    body: "Ipapakita ng Google ang mga detalye ng stream. Kopyahin ang Measurement ID: nagsisimula ito sa G-."
---
::

::callout{type="warning"}
I-check kung may typo ang address sa data stream. Hinahanap ng PostingExpress.ai sa mga Analytics property mo ang may web stream na may address ng website mo. Kapag iba ang address, hindi namin ito mahahanap.
::

Para mahanap ulit ang Measurement ID sa susunod, buksan ang **Admin**, tapos ang **Data streams**, at pindutin ang stream mo.

## Hakbang 3: I-install ang Google tag sa website mo

Ang tag ay ang maliit na code na nagsasabi sa Analytics tungkol sa bawat pagbisita. Kung paano mo ito idadagdag ay depende sa kung anong platform ang gamit ng website mo.

### Shopify

::process-steps
---
items:
  - title: "I-install ang Google & YouTube"
    body: "Sa Shopify App Store, i-search ang Google & YouTube at i-install ito. Libreng app ito na gawa mismo ng Google."
  - title: "Simulan ang pag-set up ng Analytics"
    body: "Buksan ang app mula sa Sales channels. Sa bahaging nagtatanong kung Google Analytics 4 lang ang gusto mong i-set up, pindutin ang Get started."
  - title: "Piliin ang property mo"
    body: "Mag-sign in gamit ang Google account mula sa hakbang 1, piliin ang property mo sa listahan, pindutin ang Connect at pagkatapos ang Confirm."
---
::

Dapat bukas sa publiko ang store mo: ayon sa Shopify, hindi mabibilang ng Analytics ang mga pagbisita habang naka-private mode ang store.

### Wix

Kailangan ng Wix ng Premium plan at ng naka-connect na sarili mong domain bago ito makapagpadala ng mga pagbisita sa Analytics.

::process-steps
---
items:
  - title: "Buksan ang Marketing Integrations"
    body: "Sa Wix dashboard mo, pumunta sa Settings at piliin ang Marketing Integrations."
  - title: "I-connect ang Google Tag"
    body: "Pindutin ang Connect sa ilalim ng Google Tag, tapos ang Add Google Tag ID."
  - title: "I-paste ang Measurement ID mo"
    body: "I-paste ang G- code mula sa hakbang 2, nang walang space sa unahan nito, at pindutin ang Save."
---
::

### WordPress

- **Ang mabilis na paraan:** i-install ang libreng plugin na **Site Kit by Google** (Plugins, tapos Add New, tapos i-search ang Site Kit). Habang sine-set up ito, i-check ang box para i-connect ang Google Analytics at piliin ang property mo. Kung naka-set up na ang Site Kit, buksan ang **Site Kit**, tapos ang **Settings**, tapos ang **Connect More Services**.
- **Gamit ang ibang plugin:** maraming SEO at analytics plugin ang may box para sa Measurement ID. I-paste doon ang `G-` code at i-save.

Isang paraan lang ang gamitin. Kapag dalawa ang tag sa iisang website, dalawang beses mabibilang ang bawat pagbisita.

### Iba pang website

Sa Analytics, buksan ang **Admin**, tapos ang **Data streams**, pindutin ang stream mo, tapos ang **View tag instructions** at **Install manually**. Kopyahin ang buong code at i-paste ito kasunod mismo ng opening na head tag sa bawat page ng website mo. Kung hindi mo kayang i-edit ang code nang mag-isa, ipadala ang mga instruction na iyon sa gumawa ng website.

## Hakbang 4: I-check kung gumagana ito

1. Buksan ang website mo sa ibang tab o sa phone mo, at mag-click sa dalawa o tatlong page.
2. Sa Analytics, buksan ang **Reports**, tapos ang **Realtime**.
3. Sa loob ng ilang minuto, dapat may makita kang kahit isang bisita: ikaw iyon.

Ayon sa Google, puwedeng abutin ng hanggang 30 minuto bago magsimula ang pagkolekta ng data pagkatapos ma-install ang tag, kaya maghintay muna nang kaunti bago mag-alala.

::callout{type="tip"}
Kung may cookie banner ang website mo, karaniwang hindi nabibilang ang bisitang hindi tumanggap nito. Kaya mas kaunti ang pagbisitang ipapakita ng Analytics kaysa sa totoong bilang. Normal lang iyon.
::

## Hakbang 5: I-connect ang Analytics sa PostingExpress.ai

1. Sa PostingExpress.ai dashboard mo, pindutin ang **I-connect ang Analytics** sa mga hakbang sa pag-set up, o ang **I-connect** sa page na Mga integration.
2. Piliin ang parehong Google account na ginamit mo sa hakbang 1.
3. Sa permission screen ng Google, panatilihing naka-check ang box na Analytics at pindutin ang **Continue**.

Pareho ito sa Google sign-in para sa Search Console, kaya kung pananatilihin mong naka-check ang dalawang box, isang sign-in lang ang kailangan para ma-connect ang dalawa. Binabasa lang namin ang mga numero mo. Wala kaming binabago kahit kailan sa Analytics mo.

**Nasa ibang Google account ba ang property?** Buksan ang Analytics gamit ang account na may-ari nito, pumunta sa **Admin**, tapos sa **Property access management**, idagdag ang email address ng Google account na ikino-connect mo sa PostingExpress.ai, at bigyan ito ng role na **Viewer**. Sapat na ang Viewer, dahil nagbabasa lang kami.

## Ano ang aasahan pagkatapos

| Kailan | Ano ang makikita mo |
|---|---|
| Sa loob ng 30 minuto | Ang sarili mong pagbisita sa Realtime report. |
| Pagkalipas ng 24 hanggang 48 oras | Ang unang buong araw sa mga standard na report ng Analytics. |
| Sa PostingExpress.ai | Ipinapakita ng page na Traffic at mga kakumpitensya ang huling 28 araw: bawat pagbisita, kung saan ito galing, at kung ilan ang galing sa mga AI assistant. |
| Hindi kailanman | Mga pagbisita bago na-install ang tag. |

## Kapag may nagkaproblema

| Problema | Malamang na dahilan | Ano ang gagawin |
|---|---|---|
| Walang ipinapakitang bisita ang Realtime | Wala sa live na website ang tag, o tinanggihan mo ang cookie banner | I-check ulit ang hakbang 3, tanggapin ang cookies sa sarili mong pagbisita, maghintay ng 30 minuto |
| Dalawang beses nabibilang ang bawat pagbisita | Naidagdag ang tag sa dalawang lugar | Itira ang isa, alisin ang isa pa |
| Walang mahanap na property ang PostingExpress.ai para sa website mo | Iba ang address sa data stream, o nasa ibang Google account ang property | Ayusin ang address sa Admin, tapos Data streams, o idagdag ang account mo bilang Viewer |
| Di-hamak na mas mababa ang mga numero kaysa sa inaasahan mo | Hindi nabibilang ang mga bisitang tumatanggi sa cookies | Wala: ikumpara ang buwan sa buwan, hindi sa ibang tool |

## Ang checklist mo sa pag-set up

::checklist
---
title: "Google Analytics 4, naka-set up na"
items:
  - "May Analytics account ako at isang property para sa website ko."
  - "Eksaktong address ng website ko ang nasa web data stream."
  - "Isang beses lang naka-install ang Google tag, sa bawat page."
  - "Nakita ko ang sarili kong pagbisita sa Realtime report."
  - "Naka-connect na ang Analytics sa PostingExpress.ai gamit ang parehong Google account."
---
::

## Mga susunod na hakbang

Kapag naka-connect na ang dalawang tool, ipinapakita ng dashboard mo kung ano ang sine-search ng mga tao at kung ano ang ginagawa nila pagdating nila. Para masubaybayan kung gaano kadalas binabanggit ng mga AI assistant ang negosyo mo, na hindi nakikita ng Analytics, basahin ang [paano sukatin ang AI visibility mo](/learn/measure-ai-visibility). Hindi ka pa gumagamit ng PostingExpress.ai? Tingnan kung ano ang itsura ng dashboard at ng report sa [sample na SEO at GEO report](/results).
