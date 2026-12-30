---
title: "Mga AI crawler at robots.txt: alin ang papayagan o iba-block"
description: "Reference table ng GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended at iba pa: ginagawa ng bawat isa at mga robots.txt rule na makokopya."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "Magkakaibang crawler ang pinapatakbo ng mga AI company para sa magkakaibang trabaho: paghahanap ng mga source na isa-cite sa mga sagot, pagkuha ng page kapag hiniling ng user, at pangongolekta ng data para i-train ang mga model. Puwede mong payagan o i-block ang bawat isa nang hiwalay."
  - "Kung gusto mong mairekomenda, huwag i-block ang mga answer crawler at search crawler (halimbawa OAI-SearchBot, Claude-SearchBot, PerplexityBot) o ang mga karaniwang search crawler (Googlebot, Bingbot)."
  - "Hiwalay na desisyon ang pag-block sa isang training crawler gaya ng GPTBot, ClaudeBot o Google-Extended, at hindi iyon sapat para maalis ka sa mga sagot ng AI o sa Google Search."
  - "Ang robots.txt ay pakiusap, hindi kandado. I-check ang resulta gamit ang libreng checker, at i-check din ang firewall o CDN mo."
faq:
  - q: "Kapag in-block ko ang GPTBot, titigil ba ang ChatGPT sa pagrekomenda sa akin?"
    a: "Ayon sa OpenAI, magkakahiwalay ang mga setting ng mga crawler nito. Para sa training data ang GPTBot, habang ginagamit naman ang OAI-SearchBot para ipakita ang mga site sa ChatGPT search. Ang pag-block sa GPTBot lang ay hindi dapat mag-alis sa iyo sa mga sagot na may search, pero kumpirmahin ito sa kasalukuyang dokumentasyon ng OpenAI."
  - q: "Makakasama ba sa mga ranking ko sa Google ang pag-block sa Google-Extended?"
    a: "Hindi. Inilalarawan ng Google ang Google-Extended bilang kontrol kung gagamitin ang content para sa Gemini at sa ilang partikular na gamit sa AI. Sa Googlebot umaasa ang Google Search at AI Overviews."
  - q: "Sumusunod ba sa robots.txt ang lahat ng crawler?"
    a: "Sumusunod ang mga kilala at maaayos na crawler, pero boluntaryo ang pagsunod. Ang mga fetcher na pinapagana ng user (kapag may taong nag-utos sa assistant na buksan ang isang page) ay puwedeng iba ang turing ng ilang operator. Gumamit ng mga rule sa firewall o server kung kailangan mo ng siguradong pagpapatupad."
  - q: "Saan inilalagay ang robots.txt?"
    a: "Sa root ng domain mo: https://yourdomain.com/robots.txt. Kailangan ng bawat subdomain ang sarili nitong file."
  - q: "Paano ko ito ite-test?"
    a: "Gamitin ang libre naming robots.txt checker para sa AI crawler, na bumabasa sa file mo ayon sa mga standard na rule ng robots.txt at nagpapakita ng status ng bawat bot."
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "Hindi sigurado kung ano ang pinapayagan ng robots.txt mo? I-check ito sa loob ng ilang segundo gamit ang libreng robots.txt checker para sa AI crawler."
  button: "Buksan ang libreng checker"
  to: "/tools/robots-checker"
translatedFrom: "5f1c354260ff169d"
---

Ang **robots.txt** ay isang plain-text file sa root ng website mo na nagsasabi sa mga crawler kung aling mga bahagi ng site ang puwede nilang kunin. Para sa AI visibility, mahalaga ito sa bagong paraan: may mga AI crawler na naghahanap ng mga source na isa-cite sa mga sagot, at kapag in-block mo sila, malaki ang bawas sa tsansang mabanggit ka.

::callout{type="tip" title="I-check muna ang sa iyo"}
Gamitin ang [libreng robots.txt checker para sa AI crawler](/tools/robots-checker) para makita kung alin sa mga bot sa ibaba ang nakakaabot sa home page mo ngayon.
::

## Ang tatlong trabaho ng mga AI crawler

| Trabaho | Ano ang nangyayari | Kapag in-block mo ito |
|---|---|---|
| **Search at mga sagot** | Ini-index ng crawler ang mga page para mahanap at ma-cite ng assistant ang mga ito | Malaki ang bawas sa tsansang ma-cite ka sa mga sagot ng assistant na iyon |
| **Pagkuha ng page na hiniling ng user** | May taong nag-utos sa assistant na buksan ang isang page, at binibisita ito ng isang fetcher | Baka hindi mabasa ng assistant ang page mo kapag hiniling |
| **Training** | Kinokolekta ang content para bumuo o magpahusay ng mga model | Hindi ginagamit sa training ang content mo (ng mga crawler na sumusunod sa rule) |

## Reference table ng mga AI crawler at search crawler

Ang mga pangalan at kilos ay ayon sa dokumentasyon ng bawat operator noong isinulat ito. Kumpirmahin sa page ng operator bago umasa sa mga ito, dahil nagbabago ang mga ito.

| User-agent token | Operator | Trabaho | Kung layunin mong mairekomenda |
|---|---|---|---|
| `Googlebot` | Google | Pag-crawl para sa search, at source din ng AI Overviews | Payagan |
| `Bingbot` | Microsoft | Search ng Bing, na pinagkukunan ng Copilot | Payagan |
| `OAI-SearchBot` | OpenAI | Ipakita ang mga site sa ChatGPT search | Payagan |
| `ChatGPT-User` | OpenAI | Kunin ang isang page kapag hiniling ng user ng ChatGPT | Payagan |
| `GPTBot` | OpenAI | Mangolekta ng training data | Ikaw ang magpapasya |
| `Claude-SearchBot` | Anthropic | Pahusayin ang search results ng Claude | Payagan |
| `Claude-User` | Anthropic | Kunin ang isang page kapag hiniling ng user ng Claude | Payagan |
| `ClaudeBot` | Anthropic | Mangolekta ng training data | Ikaw ang magpapasya |
| `PerplexityBot` | Perplexity | I-index ang mga page na puwedeng i-cite ng Perplexity | Payagan |
| `Perplexity-User` | Perplexity | Kunin ang isang page kapag hiniling ng user | Payagan |
| `Google-Extended` | Google | Control token: paggamit ng content para sa Gemini at sa ilang partikular na gamit sa AI | Ikaw ang magpapasya (walang epekto sa Search) |
| `Applebot-Extended` | Apple | Control token: paggamit ng content para sa mga AI model ng Apple | Ikaw ang magpapasya |
| `CCBot` | Common Crawl | Pampublikong web dataset na malawakang ginagamit sa training ng mga model | Ikaw ang magpapasya |
| `Meta-ExternalAgent` | Meta | Mangolekta ng content para sa mga model ng Meta AI | Ikaw ang magpapasya |
| `Bytespider` | ByteDance | Mangolekta ng content para sa mga AI product ng ByteDance | Ikaw ang magpapasya |
| `Amazonbot` | Amazon | Alexa at mga sagot ng AI ng Amazon | Payagan kung may kaugnayan sa iyo |

## Mga rule na puwedeng i-copy-paste para sa tatlong karaniwang layunin

### Layunin 1: makita kahit saan (at payagan ang training)

Ganito rin ang resulta kapag wala ka talagang robots.txt. Panatilihing naka-block ang mga pribadong bahagi.

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### Layunin 2: ma-cite sa mga sagot ng AI, pero hindi sumali sa training ng mga model

```text
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

Hindi nabanggit ang mga search crawler at answer crawler (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot at iba pa), kaya sinusunod nila ang mga rule ng `*` at nababasa nila ang mga pampublikong page mo.

### Layunin 3: i-block ang lahat ng AI crawler

Piliin lang ito kung ayaw mong gamitin o i-cite ng anumang AI product ang content mo, at tanggap mong malamang na hindi ka mairerekomenda.

```text
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: CCBot
Disallow: /
```

## Aling pagpipilian ang bagay sa negosyo mo?

| Uri ng negosyo | Karaniwang pinipili | Dahilan |
|---|---|---|
| Lokal na negosyo, tindahan, restaurant, clinic | Layunin 1 o 2 | Gusto mong mahanap at mairekomenda |
| Online store | Layunin 1 o 2 | Puwedeng magdala ng mga mamimili ang impormasyon ng produkto sa mga sagot ng AI |
| Publisher na may bayad na content | Layunin 2 o 3 | Protektahan ang halaga ng content; timbangin ang mawawalang visibility |
| Pribadong site o para lang sa mga miyembro | Layunin 3 at may login | Panatilihing wala ang content sa mga pampublikong index |

## Ang mga numero sa likod ng robots.txt

Nakadokumento sa Google ang mga eksaktong limit sa pagbasa nito sa file. Puwedeng iba ang ibang crawler, pero ligtas na batayan ang mga ito.

::stat-row
---
items:
  - value: "500 KiB"
    label: "Pinakamalaking size ng robots.txt na binabasa ng Google. Binabalewala ang mga rule na lampas doon."
    source: "Google Search Central, specification ng robots.txt"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24 oras"
    label: "Ganito katagal karaniwang naka-cache sa Google ang robots.txt mo, kaya puwedeng abutin nang hanggang isang araw bago mapansin ang isang pagbabago."
    source: "Google Search Central, specification ng robots.txt"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50,000 URL"
    label: "Maximum sa bawat sitemap file (o 50 MB kapag hindi naka-compress). Gumagamit ng ilang sitemap ang mas malalaking site."
    source: "Google Search Central, pagbuo ng sitemap"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## Ano ang nangyayari kapag wala o sira ang robots.txt

Kasinghalaga ng laman ng file kung paano ito ibinibigay ng server. Ganito ang turing ng Google sa bawat response; iba-iba ang ibang crawler, kaya i-test ang mga mahalaga sa iyo.

| Ano ang ibinabalik ng server mo para sa /robots.txt | Ano ang ginagawa ng Google | Panganib para sa iyo |
|---|---|---|
| **200 na may mga rule** | Sinusunod ang mga rule | Wala kung tama ang mga rule |
| **404 o iba pang 4xx (hindi 429)** | Itinuturing na walang file: walang restriction | Nako-crawl ang lahat, pati ang mga pribadong bahagi |
| **Mga redirect** (hanggang limang hop) | Sinusundan ang mga ito; pagkalampas doon, itinuturing nang 404 | Tahimik na natatanggal ng redirect loop ang mga rule mo |
| **5xx o 429** | Itinitigil muna ang pag-crawl nang hanggang 12 oras, saka ginagamit ang huling maayos na kopya nang hanggang 30 araw | Puwedeng maantala ng sirang server ang pag-crawl sa buong site |
| **Timeout o DNS error** | Karaniwang humihinto sa pag-crawl hanggang maayos ito | Parehong humihinto ang pag-crawl at ang citation ng AI |

## Saan ito babaguhin sa mga karaniwang platform

Nagbabago ang mga menu, kaya hanapin ang kasalukuyang pangalan sa mga help page ng platform mo.

| Platform | Saan karaniwang makikita ang robots.txt | Karaniwang patibong |
|---|---|---|
| **WordPress** | Isang virtual file na ine-edit sa SEO plugin mo, o isang totoong file sa root ng site | Isang security o privacy setting na nagtataboy sa mga crawler sa buong site |
| **Shopify** | Isang awtomatikong ginawang file na puwede mong i-customize gamit ang template | Ang akalaing hindi mo ito puwedeng i-edit, o ang masira ang mga default na rule kapag in-edit mo |
| **Wix** | Puwedeng i-edit sa bahagi ng SEO tools ng dashboard mo | Ang maiwang naka-on ang staging setting o ang setting na “hide from search” |
| **Squarespace** | Awtomatikong ginagawa, at limitado ang puwedeng i-edit | Ang aksidenteng paggamit ng toggle ng search visibility para sa buong site |
| **Custom na site o hosting** | Isang text file sa root ng site | Ang pag-upload nito sa isang subfolder, kung saan hindi titingin ang mga crawler |
| **Cloudflare o ibang CDN** | Wala sa robots.txt: nasa mga setting para sa bot o AI crawler | Isang one-click na pag-block sa AI bot na nangingibabaw sa pinapayagan ng robots.txt |

## Mga pagkakamali ayon sa laki ng pinsala

Ang sarili naming ranking bilang mga editor kung gaano kalaki ang pinsala ng bawat pagkakamali sa negosyong gustong mahanap.

::ranking-table
---
title: "Mga pagkakamali sa robots.txt at crawler (pagtatasa ng aming mga editor)"
scoreLabel: "Pinsala"
headers: ["Gaano kadalas", "Gaano kadaling makita"]
rows:
  - name: "Disallow: / para sa buong site na naiwan mula sa development o staging"
    score: 98
    cells: ["Madalas", "Madali gamit ang checker"]
  - name: "CDN o firewall na nagba-block sa mga AI bot at hindi kilalang bot"
    score: 90
    cells: ["Madalas", "Mahirap: hindi nakikita sa robots.txt"]
  - name: "Na-block ang mga search crawler (OAI-SearchBot, PerplexityBot) gayong training lang ang gustong i-block"
    score: 84
    cells: ["Madalas", "Madali gamit ang checker"]
  - name: "Mga server error o redirect loop sa /robots.txt"
    score: 78
    cells: ["Paminsan-minsan", "Katamtaman"]
  - name: "Mga rule na nasa file ng maling subdomain"
    score: 62
    cells: ["Paminsan-minsan", "Katamtaman"]
  - name: "File na lampas 500 KiB, kaya nababalewala ang mga rule sa dulo"
    score: 40
    cells: ["Bihira", "Katamtaman"]
---
::

## Mga rule na madalas pagkamalian

1. **Isang group sa bawat user-agent.** Sinusunod ng bot ang pinakatiyak na group na bumabanggit sa pangalan nito. Kapag may sariling group ang `GPTBot`, hindi na ito sakop ng mga rule ng `*`.
2. **Hindi ang pagkakasunod-sunod ng mga rule ang nagpapasya.** Ang pinakamahabang rule na tumutugma ang nananalo, at kapag tabla, `Allow` ang nananalo.
3. **Pinapayagan ng blangkong `Disallow:` ang lahat.** Bina-block naman ng `Disallow: /` ang lahat.
4. **Kailangan ng bawat subdomain ang sarili nitong file.** Hiwalay ang `shop.yourdomain.com/robots.txt`.
5. **Huwag umasa sa robots.txt para sa security.** Ang mga page na naka-block sa robots.txt ay puwede pa ring ma-link at makita ng mga tao.
6. **Pag-crawl ang bina-block ng robots.txt, hindi ang pag-index.** Para hindi lumabas ang isang page sa search results, gumamit ng `noindex` na rule sa page na naaabot ng mga crawler.

## Ang isa pang lugar kung saan naba-block ang mga bot: ang firewall o CDN mo

Maraming site ang nagba-block ng mga AI bot kahit walang rule sa robots.txt. Kayang i-challenge o tanggihan ng mga security plugin, web application firewall at CDN ang mga hindi kilalang bot, at may ilang CDN na nag-aalok ng one-click na pag-block sa AI bot na puwedeng naka-on na bilang default sa mga bagong site. Kapag “Pinapayagan” ang sabi ng checker pero hindi pa rin mabasa ng mga assistant ang mga page mo, tingnan ang:

- Mga setting para sa bot o AI crawler ng CDN o firewall mo.
- Mga security plugin ng WordPress na may bot protection.
- Mga rate limit o pag-block ng bansa sa level ng hosting.

## Pagtiyak na gumana ito

::process-steps
---
title: "Check na may apat na hakbang"
items:
  - title: "Buksan ang robots.txt mo"
    body: "Puntahan ang https://yourdomain.com/robots.txt sa browser at basahin ito. Kapag HTML page ang nakita mo, wala ang file."
  - title: "Patakbuhin ang checker"
    body: "Gamitin ang libreng robots.txt checker para sa AI crawler para makita ang status ng bawat bot para sa home page mo."
  - title: "I-check ang server logs mo"
    body: "Hanapin ang mga pangalan ng crawler sa logs mo para matiyak na bumibisita sila at nakakakuha ng normal na response."
  - title: "Mag-test sa isang assistant"
    body: "Ipa-summarize sa isang assistant na may search ang isang page sa site mo at tingnan kung nababasa nito iyon."
---
::

## Mga susunod na hakbang

Basahin ang [Ipinaliwanag ang llms.txt](/learn/llms-txt-explained) para sa isa pang file na madalas itanong ng mga tao, at ang [paano pinipili ng mga AI assistant kung sino ang irerekomenda](/learn/how-ai-assistants-choose-who-to-recommend) para sa mas malawak na larawan. Isang file lang ang binabasa ng checker. Ipinapakita rin ng [libreng website check](/free-check) kung aling mga AI crawler ang nakakabasa sa site mo, pati ang iba pang technical na isyu nito.
