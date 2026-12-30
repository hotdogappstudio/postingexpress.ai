---
title: "Paliwanag sa llms.txt: ang nagagawa nito at ang hindi"
description: "Ano ang llms.txt, paano ito isulat, sino talaga ang bumabasa nito, at bakit dapat maliit na dagdag lang ito at hindi ang pangunahin mong GEO strategy."
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "Ang llms.txt ay isang iminumungkahing convention: isang Markdown file sa yourdomain.com/llms.txt na nagbubuod ng site mo para sa mga AI tool at nagli-link sa pinakamahuhusay mong page."
  - "Sa pagkakaalam namin, hindi pa kinukumpirma ng mga pangunahing AI provider na ginagamit nila ito kapag sumasagot ng mga tanong, at sinabi ng Google na hindi nito ito ginagamit para sa Search."
  - "Mura itong idagdag at puwedeng makatulong sa mga agent at developer tool na talagang bumabasa nito, kaya makatwirang maliit na dagdag ito, pero hindi ito paraan para tumaas ang ranking mo o mairekomenda ka."
  - "Di-hamak na mas mahalaga ang malilinaw na page, structured data at access ng crawler."
faq:
  - q: "Ginagamit ba ng ChatGPT, Gemini o Claude ang llms.txt?"
    a: "Wala kaming alam na kumpirmasyon mula sa mga pangunahing provider na binabasa nila ang llms.txt para pumili ng mga sagot, at sinabi ng Google na hindi nito ito ginagamit para sa Search. May ilang tool, coding assistant at agent na bumabasa nito. Tingnan ang dokumentasyon ng mga provider para sa kasalukuyang status."
  - q: "Pareho lang ba ang llms.txt at robots.txt?"
    a: "Hindi. Sinasabi ng robots.txt sa mga crawler kung ano ang puwede at hindi nila puwedeng kunin. Ang llms.txt naman ay isang buod na nababasa ng tao at ng makina, at itinuturo nito ang mga pinakakapaki-pakinabang mong page. Wala itong bina-block o pinapayagan."
  - q: "Dapat ko ba itong idagdag?"
    a: "Ilang minuto lang ito at walang masamang epekto, kaya oo kung may oras ka, pero pagkatapos lang ng mga pangunahing kailangan: mga page na nako-crawl, malinaw na impormasyon, schema markup at access ng AI crawler."
  - q: "Ano ang llms-full.txt?"
    a: "Isang opsyonal at mas mahabang kasamang file na naglalaman ng buong text ng mahahalagang page sa iisang lugar, para sa mga tool na mas gustong kunin ang lahat nang isang bagsakan."
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Gumawa ng malinis na llms.txt sa loob ng dalawang minuto gamit ang libreng generator, saka i-check ang buong site mo."
  button: "Buksan ang llms.txt generator"
  to: "/tools/llms-txt-generator"
translatedFrom: "c35a4bc0570ab969"
---

Ang **llms.txt** ay isang mungkahi, na inilathala ni Jeremy Howard noong Setyembre 2024 at inilalarawan sa llmstxt.org, para sa isang simpleng Markdown file sa root ng website mo. Binibigyan nito ang mga AI tool ng maikli at malinis na buod kung sino ka at ng mga link sa mga page na pinakamahalaga, nang walang kalat ng mga menu, script at ad.

## Ano ang itsura ng file

```markdown
# Blue Door Cafe

> Specialty coffee and brunch in Mong Kok, Hong Kong. Open daily 8am to 6pm.
> Dine-in, takeaway and same-day delivery within Kowloon.

## Menu and prices
- [Drinks](https://bluedoor.example/drinks): espresso, filter and seasonal drinks
- [Brunch](https://bluedoor.example/brunch): all-day brunch menu

## Visit us
- [Location and hours](https://bluedoor.example/visit): address, map, opening hours
- [Delivery](https://bluedoor.example/delivery): areas, fees and cut-off times
```

May apat na bahagi ang istruktura: isang title, isang buod na isang talata sa loob ng quote block, mga opsyonal na detalye, saka mga section ng mga link na may maiikling tala.

## Nakakatulong ba ito? Isang tapat na pagtatasa

| Tanong | Ano ang alam |
|---|---|
| Opisyal na standard ba ito? | Hindi. Mungkahi ito ng komunidad. |
| Sinasabi ba ng mga pangunahing AI provider na binabasa nila ito para pumili ng mga sagot? | Wala kaming alam. Tingnan ang dokumentasyon nila para sa mga update. |
| Ginagamit ba ito ng Google para sa Search? | Sinabi ng Google na hindi. |
| May gumagamit ba nito? | May ilang developer tool, coding assistant at agent framework na kumukuha nito para makakuha ng dokumentasyon sa malinis na anyo. |
| Puwede ba itong makasama? | Napakalabo, kung tama ang content at tugma ito sa site mo. |
| Sulit ba ang effort? | Oo, kahit papaano, pagkatapos ng mga pangunahing kailangan. |

::callout{type="warning" title="Huwag palakihin ang kaya nitong gawin"}
Mag-ingat sa sinumang nagbebenta ng llms.txt bilang paraan para mag-rank sa ChatGPT. Pumipili ang mga assistant ng source gamit ang search at mga quality signal, gaya ng ipinaliwanag sa [paano pinipili ng mga AI assistant kung sino ang irerekomenda](/learn/how-ai-assistants-choose-who-to-recommend).
::

## llms.txt vs robots.txt vs sitemap.xml vs schema

| File o markup | Layunin | Para kanino | Epekto |
|---|---|---|---|
| `robots.txt` | Payagan o i-block ang pag-crawl | Lahat ng crawler | Ipinapatupad ng mga crawler na sumusunod dito |
| `sitemap.xml` | Ilista ang mga URL na gusto mong ma-crawl | Mga search engine | Nakakatulong para madiskubre ang mga page |
| `llms.txt` | Ibuod ang site mo at ituro ang mahahalagang page | Mga AI tool na bumabasa nito | Opsyonal, hindi pa kumpirmado sa karamihan ng provider |
| Schema (JSON-LD) | Ilarawan ang impormasyon sa isang page sa structured na anyo | Mga search engine at AI system | Tinutulungan ang mga makina na basahin nang tama ang impormasyon |

Tingnan ang [mga AI crawler at robots.txt](/learn/ai-crawlers-robots-txt) at ang [gabay sa schema markup](/learn/schema-markup-guide).

## Paano sumulat ng maayos na llms.txt

::checklist
---
title: "Checklist para sa llms.txt"
items:
  - "Gamitin ang pangalan ng negosyo o site bilang nag-iisang # heading."
  - "Isulat ang buod bilang simpleng impormasyon: ano ang ginagawa mo, saan, para kanino. Walang slogan."
  - "Ilista lang ang mga pinakakapaki-pakinabang mong page, hindi ang bawat page."
  - "Lagyan ang bawat link ng maikling tala kung ano ang laman nito."
  - "Gumamit ng buong URL, at tiyaking gumagana ang bawat link."
  - "Panatilihin itong tama at i-update kapag nagbago ang mga presyo, oras o serbisyo."
  - "I-host ito sa root para bumukas ito sa yourdomain.com/llms.txt."
---
::

Makakagawa ka nito nang hindi mano-manong sumusulat ng Markdown gamit ang [libreng llms.txt generator](/tools/llms-txt-generator).

## Saan ito ilalagay sa mga karaniwang platform

| Platform | Karaniwang paraan |
|---|---|
| WordPress | Isang plugin na naglalabas ng plain-text file sa root, o mag-upload gamit ang file manager ng host mo |
| Shopify | Hindi puwedeng maglagay ng kahit anong file sa root ng Shopify, kaya gumamit ng URL redirect papunta sa isang naka-host na file o ng app na sumusuporta rito |
| Wix | Gumamit ng URL redirect papunta sa isang naka-host na file, o ng mga custom file option ng Wix kung available sa plan mo |
| Custom na site | Ilagay ang `llms.txt` sa web root mo |

Nagbabago ang kayang gawin ng mga platform, kaya tingnan ang mga kasalukuyang option ng platform mo.

## Paghahambing ng llms.txt at llms-full.txt

| | llms.txt | llms-full.txt |
|---|---|---|
| **Ano ang laman** | Isang maikling buod at piling listahan ng mga link | Ang buong text ng mahahalagang page sa iisang file |
| **Laki** | Maliit, isa o dalawang screen | Puwedeng malaki |
| **Pinakabagay para sa** | Bawat site na gustong magkaroon ng malinis na entry point | Mga site ng dokumentasyon, help center at reference |
| **Panganib** | Mababa | Nadodoble ang content; dapat laging tugma sa site |
| **Hatol para sa maliit na negosyo** | Sulit idagdag pagkatapos ng mga pangunahing kailangan | Kadalasang hindi kailangan |

## Dapat ka bang magdagdag nito? Isang mabilis na table para makapagpasya

| Sitwasyon mo | Magdagdag ng llms.txt? | Bakit |
|---|---|---|
| Naka-block ang mga AI crawler at hindi mo napapansin | **Huwag muna.** Ayusin muna ang access | Walang silbi ang file na walang makakaabot |
| Kulang o hindi magkakatugma ang impormasyon sa mga page mo | **Huwag muna.** Ayusin muna ang mga page | Itinuturo lang ng llms.txt ang mayroon na |
| Maayos na ang mga pangunahing kailangan, lokal o maliit na negosyo | **Oo, bilang murang dagdag** | Sampung minutong trabaho, halos walang disbentaha |
| Site ng dokumentasyon, developer o software | **Oo** | Mga developer tool ang pangunahing kilalang bumabasa nito |
| Malaking site na may libo-libong page | **Oo, pero piling-pili** | I-highlight ang 10 hanggang 30 page na mahalaga |

## Saan nagkakamali sa llms.txt

Ang sarili naming ranking bilang mga editor ng mga pagkakamaling dahilan para mawalan ng silbi ang file o maging nakakaligaw ito.

::ranking-table
---
title: "Mga pagkakamali sa llms.txt (pagtatasa ng aming mga editor)"
scoreLabel: "Pinsala"
headers: ["Bakit ito mahalaga", "Madaling ayusin?"]
rows:
  - name: "Mga link sa mga page na naka-block, sira o naka-redirect"
    score: 90
    cells: ["Dinadala ang mga tool sa dead end", "Oo"]
  - name: "Impormasyong hindi tugma sa website mo"
    score: 86
    cells: ["Lumilikha ng magkakasalungat na source", "Oo"]
  - name: "Paglilista ng bawat page sa halip na ang mahahalaga lang"
    score: 70
    cells: ["Natatabunan ang mahalaga", "Oo"]
  - name: "Mga marketing slogan sa halip na simpleng impormasyon"
    score: 64
    cells: ["Walang mapapakinabangang i-quote", "Oo"]
  - name: "Hindi kailanman ina-update"
    score: 62
    cells: ["Nananatiling online ang mga lumang presyo at oras", "Kailangan ng paalala"]
  - name: "Pag-host sa subfolder sa halip na sa root"
    score: 55
    cells: ["Hindi titingin doon ang mga tool", "Oo"]
---
::

## Pag-test sa file mo

::process-steps
---
title: "Test na may tatlong hakbang"
items:
  - title: "Buksan ito sa browser"
    body: "Puntahan ang yourdomain.com/llms.txt. Plain text dapat ang makita mo, hindi web page o error."
  - title: "I-click ang bawat link"
    body: "Dapat buksan ng bawat link ang tamang page na may normal na response, hindi sunod-sunod na redirect o login."
  - title: "Ikumpara ito sa site mo"
    body: "Tiyaking tugma ang mga presyo, oras at address sa mga live na page, at gamitin ang checker para makumpirmang nakikita ang file."
---
::

## Mga prayoridad: ano ang gagawin bago ang llms.txt

1. Tiyaking naaabot ng mga AI search crawler ang mga page mo ([gabay](/learn/ai-crawlers-robots-txt)).
2. Ilagay ang mahahalagang impormasyon mo sa malinaw na text sa mga page mo.
3. Magdagdag ng [schema markup](/learn/schema-markup-guide).
4. Makakuha ng magkakatugmang pagbanggit sa ibang pinagkakatiwalaang site.
5. Saka idagdag ang llms.txt.

## Mga susunod na hakbang

Gawin ang file gamit ang [libreng generator](/tools/llms-txt-generator), i-upload ito, at tiyaking bumubukas ito gamit ang [robots.txt checker para sa AI crawler](/tools/robots-checker), na nagsasabi rin kung may nakitang llms.txt. Maliit na bahagi lang ang llms.txt: ipinapakita ng [libreng website check](/free-check) ang lahat ng nakikita ng Google at ng mga AI assistant sa site mo.
