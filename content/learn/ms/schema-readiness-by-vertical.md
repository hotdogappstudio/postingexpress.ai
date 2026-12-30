---
title: "Kesediaan skema laman utama mengikut vertikal"
description: "Kajian rintis 138 laman kecantikan, fesyen, elektronik, makanan dan B2B untuk skema Organization, Product dan FAQ."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Lima vertikal, 138 laman yang boleh dibaca."
  - "Kadar tanpa skema berbeza mengikut vertikal — lihat jadual keputusan."
  - "FAQPage pada laman utama masih jarang dalam banyak sampel."
  - "Sahkan JSON-LD dalam HTML langsung, bukan hanya pada skrin aplikasi."
faq:
  - q: "Adakah anda merangkak setiap halaman produk?"
    a: "Tidak. Kajian rintis ini hanya skema peringkat laman utama."
  - q: "Adakah skema Product yang tiada pada laman utama suatu kegagalan?"
    a: "Tidak selalu. Banyak jenama meletakkan penanda Product pada URL produk. Organization pada laman utama ialah jurang asas yang lebih jelas."
related: ["schema-markup-guide", "eeat-explained", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Jana JSON-LD untuk jenis perniagaan anda."
  button: "Buka penjana skema percuma"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "9835b1fe3f10c5bf"
translatedFromCard: "28374d7d680fcea6"
---

Kami menyemak data berstruktur laman utama untuk lima vertikal — **kecantikan, fesyen, elektronik, makanan dan B2B** — mencari sebarang skema, Organization/LocalBusiness, Product, dan FAQPage.

::stat-row
---
items:
  - value: "138"
    label: "Laman merentasi lima sampel vertikal dalam kajian rintis ini."
    source: "Kajian rintis skema mengikut vertikal SEOExpress.ai, Disember 2026"
  - value: "5"
    label: "Vertikal yang dibandingkan dengan semakan skema laman utama yang sama."
    source: "Kajian rintis skema mengikut vertikal SEOExpress.ai, Disember 2026"
  - value: "13.6%"
    label: "Kadar tanpa skema dalam baris vertikal pertama (lihat jadual penuh)."
    source: "Kajian rintis skema mengikut vertikal SEOExpress.ai, Disember 2026"
---
::

## Keputusan mengikut vertikal

| Vertikal | n | Tiada skema | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
| beauty | 22 | 13.6% | 77.3% | 9.1% | 0% |
| fashion | 17 | 11.8% | 64.7% | 5.9% | 0% |
| electronics | 28 | 32.1% | 53.6% | 3.6% | 0% |
| food | 21 | 42.9% | 38.1% | 9.5% | 4.8% |
| b2b | 50 | 22% | 66% | 6% | 18% |

\*Lajur Organization termasuk padanan jenis LocalBusiness.

::bar-chart
---
title: "Bahagian tanpa skema laman utama"
unit: "%"
max: 100
items:
  - label: "beauty"
    value: 13.6
  - label: "fashion"
    value: 11.8
  - label: "electronics"
    value: 32.1
  - label: "food"
    value: 42.9
  - label: "b2b"
    value: 22
source: "Kajian rintis skema mengikut vertikal SEOExpress.ai, Disember 2026"
---
::

## Maksudnya

1. **Blog vertikal boleh memetik lajur tanpa skema** apabila mereka berkata “X% jenama Y menghantar tanpa JSON-LD laman utama.”
2. **Skema Product pada laman utama tidak diperlukan** untuk setiap perniagaan — tetapi kejelasan Organization biasanya diperlukan.
3. **FAQPage pada laman utama masih jarang** dalam banyak sampel; letakkan soalan lazim di tempat soalan itu berada.
4. **Jana penanda, kemudian sahkan dalam HTML langsung.**

## Alat

- [Penjana penanda skema](/tools/schema-generator)
- Panduan: [panduan penanda skema](/learn/schema-markup-guide)

## Nota metodologi

- JSON-LD dan microdata laman utama sahaja (bukan setiap URL produk).
- Tanda vertikal datang daripada senarai terpilih kami dalam kolam perangkakan.
- Laman yang boleh dibaca sahaja; n berbeza apabila lebih sedikit calon menjawab.

## Cara membaca kajian rintis ini

Anggap setiap peratusan sebagai snapshot **laman yang dapat kami baca sepenuhnya**, bukan banci seluruh internet. Hos yang mengehadkan kadar, mencabar, atau menolak pengambilan automatik tidak pernah masuk penyebut. Kecenderungan itu biasanya menguntungkan laman yang sudah menjawab perangkak yang sopan — berguna untuk pengendali yang mahu garis dasar teknikal yang adil, dan tidak jujur jika seseorang berpura-pura angka ini menggambarkan setiap kedai dalam pasaran.

Apabila dua platform atau pasaran diletakkan bersebelahan, bandingkan **isyarat yang sama** (contohnya sekatan GPTBot) dan jangan campurkan peraturan perangkak dengan pendapat kualiti kandungan. Siri penyelidikan ini sengaja kekal pada lapisan HTTP yang sudah didedahkan oleh alat percuma kami: keputusan robots.txt, kehadiran `llms.txt` dan kelas kualiti ringkas, jenis skema laman utama (dan kadangkala blog), pengisytiharan sitemap, serta atribut bahasa. Kami tidak bertanya kepada model berbayar sama ada sesuatu jenama “layak” dipetik.

Jika sesuatu lajur menunjukkan **n** yang kecil, nyatakan demikian apabila anda memetiknya. Sel Wix atau penerbit yang bersifat arah masih berbaloi diterbitkan dengan saiz sampel yang jujur; ia tidak berbaloi dijadikan dakwaan viral tentang seluruh platform.

## Mengapa isyarat ini masih penting untuk GEO

Pengoptimuman enjin generatif bukan hanya senarai gesaan dan sebutan jenama. Pembantu yang melayari atau mengambil semula masih perlu **mengambil** halaman, menghuraikan struktur, dan memutuskan sama ada perniagaan itu jelas. Peraturan robots.txt boleh diam-diam mengeluarkan anda daripada perangkak berorientasikan carian sambil membiarkan perangkak latihan terbuka — atau sebaliknya. Skema Organization yang tiada tidak akan menyekat perangkakan, tetapi ia menghilangkan label mesra mesin yang mudah tentang siapa anda. Fail `llms.txt` yang kosong atau templat tidak akan merosakkan kedudukan dengan sendirinya; ia tetap tempat murah untuk menunjukkan kepada ejen halaman yang anda peduli.

Tiada pembetulan ini menggantikan keterlihatan AI yang diukur (gesaan tetap, sebutan pesaing, penjejakan petikan). Ia hanya mengelakkan gol sendiri. Kajian dalam siri ini wujud supaya wartawan, agensi dan pengendali boleh memetik **sumber primer**, bukan mengitar semula anekdot.

## Apa yang kami tidak ukur

- Perangkakan seluruh laman, kandungan yang hanya dipaparkan JavaScript, atau halaman yang memerlukan log masuk
- Sama ada ChatGPT, Claude, Perplexity atau Google AI Overviews benar-benar menyebut sesuatu jenama
- Kualiti kandungan, naratif E-E-A-T, atau profil pautan balik
- Iklan berbayar, kehadiran app store, atau senarai marketplace
- Cap jari vendor CDN atau WAF yang tepat (kami hanya menghuraikan kelompok robots.txt)

Jika anda memerlukan data sebutan, jalankan imbasan keterlihatan atau panel gesaan tetap. Jika anda memerlukan bantuan salinan pada halaman, itu kerja produk yang berbeza daripada kajian rintis HTTP ini.

## Senarai semak praktikal selepas anda membaca angka

1. Buka `/robots.txt` langsung anda dan pastikan GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot dan Google-Extended sepadan dengan niat anda.
2. Ambil `/llms.txt` sendiri. Jika tiada, jana satu. Jika ia hanya stub ejen generik, tambah ringkasan sebenar dan URL penting anda.
3. Lihat sumber laman utama untuk JSON-LD. Sahkan Organization (atau LocalBusiness) sekurang-kurangnya; tambah Product/FAQ/HowTo hanya di mana kandungan halaman menyokongnya.
4. Sahkan mana-mana baris `Sitemap:` memulangkan HTTP 200 pada hos tepat yang anda isytiharkan.
5. Tetapkan `html lang` dengan sengaja. Tambah hreflang hanya apabila anda benar-benar mempunyai varian lokaliti.
6. Semak semula selepas setiap pemalam keselamatan, pratetap “bot AI” CDN, atau perubahan tema — itulah saat sekatan templat muncul.

## Kebolehulangan dan pemetikan

Metrik agregat untuk kajian ini dibekukan di bawah `research/benchmarks-2026/studies/schema-readiness-by-vertical/summary.json` dalam repositori produk. Kolam perangkakan yang dikongsi berada di `research/benchmarks-2026/pool/results.jsonl`. Kami tidak menerbitkan senarai lead atau e-mel. Apabila anda memetik sesuatu angka, namakan tajuk kajian, bulan (Disember 2026), dan **n** yang dicetak di sebelah angka itu.

Alat percuma berkaitan di SEOExpress.ai: [penyemak robots.txt perangkak AI](/tools/robots-checker), [penjana llms.txt](/tools/llms-txt-generator), dan [penjana penanda skema](/tools/schema-generator). Panduan Learn berkaitan termasuk [perangkak AI dan robots.txt](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), dan [penanda skema](/learn/schema-markup-guide).

## Kesimpulan

Merentasi **138** laman, penerimaan skema laman utama masih berbeza mengikut vertikal. Gunakan jadual sebagai kajian rintis yang boleh dipetik, bukan sebagai dakwaan tentang setiap jenama dalam setiap industri.
