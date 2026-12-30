---
title: "Siapa lebih banyak menyekat perangkak AI: penerbit atau kedai PKS?"
description: "Kajian rintis: 62.9% penerbit vs 13% kedai PKS menyekat sekurang-kurangnya satu perangkak AI yang kami jejaki."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Kadar sebarang sekatan AI penerbit: 62.9% (n=35)."
  - "Kadar sebarang sekatan AI PKS: 13% (n=100)."
  - "Perangkak latihan dan carian patut diputuskan secara berasingan."
  - "Menyalin robots.txt penerbit ke kedai boleh menjadi tetapan lalai yang salah."
faq:
  - q: "Adakah sekatan penerbit “salah”?"
    a: "Tidak semestinya. Bilik berita sering mempunyai kebimbangan pelesenan dan latihan. Kedai PKS biasanya mengoptimumkan untuk penemuan sebaliknya."
  - q: "Adakah anda termasuk Googlebot?"
    a: "Kami melaporkan Google-Extended secara berasingan. Pengumpulan sebarang-AI memfokuskan pada token berorientasikan AI selain Googlebot/Bingbot klasik."
related: ["ai-crawlers-robots-txt", "which-sources-ai-cites", "measure-ai-visibility"]
cta:
  text: "Semak peraturan benarkan dan sekat anda untuk perangkak AI."
  button: "Buka penyemak robots.txt percuma"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "fb9a4b659d8279ef"
translatedFromCard: "c18f1c97a4c6600e"
---

Bilik berita dan penerbit bebas sering membahaskan perangkakan AI. Laman Shopify, WordPress dan Wix PKS biasanya mahu ditemui. Kami membandingkan kadar sekatan untuk perangkak AI utama merentasi kedua-dua rangka.

::stat-row
---
items:
  - value: "62.9%"
    label: "Penerbit yang menyekat sekurang-kurangnya satu perangkak AI bukan Google/Bing yang kami jejaki."
    source: "Kajian rintis penerbit vs PKS SEOExpress.ai, Disember 2026 (n=35 penerbit)"
  - value: "13%"
    label: "Kedai PKS yang menyekat sekurang-kurangnya satu perangkak AI bukan Google/Bing yang kami jejaki."
    source: "Kajian rintis penerbit vs PKS SEOExpress.ai, Disember 2026 (n=100 PKS)"
  - value: "42.9%"
    label: "Kadar sekatan GPTBot penerbit."
    source: "Kajian rintis penerbit vs PKS SEOExpress.ai, Disember 2026 (n=35)"
---
::

## Kadar sekatan

| Bot | Penerbit (n=35) | Kedai PKS (n=100) |
|---|---:|---:|
| GPTBot | 42.9% | 4% |
| OAI-SearchBot | 25.7% | 3% |
| ClaudeBot | 57.1% | 7% |
| PerplexityBot | 42.9% | 6% |
| Google-Extended | 28.6% | 5% |
| CCBot | 57.1% | 9% |
| Sebarang bot AI yang kami jejaki* | 62.9% | 13% |

\*Tidak menganggap Googlebot/Bingbot sahaja sebagai “sekatan AI” dalam pengumpulan sebarang-AI.

::bar-chart
---
title: "Kadar sekatan GPTBot"
unit: "%"
max: 100
items:
  - label: "Penerbit"
    value: 42.9
  - label: "Kedai PKS"
    value: 4
source: "Kajian rintis penerbit vs PKS SEOExpress.ai, Disember 2026"
---
::

## Maksudnya

1. **Insentif penerbit dan PKS berbeza** — jangkakan lebih banyak sekatan bot latihan pada domain berita.
2. **Kedai PKS yang menyalin robots.txt penerbit** mungkin secara tidak sengaja menolak permukaan jawapan yang mereka mahu.
3. **Bandingkan GPTBot vs OAI-SearchBot** sebelum anda menampal senarai “sekat AI”.
4. **Ini akses, bukan kualiti petikan.**

## Semak peraturan anda

- [Penyemak robots.txt perangkak AI](/tools/robots-checker)

## Nota metodologi

- Rangka penerbit: domain berita/media terpilih dalam kolam perangkakan.
- Rangka PKS: pengesanan Shopify / WordPress / Wix (dan rangka bertanda).
- Laman yang boleh dibaca sahaja.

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

Metrik agregat untuk kajian ini dibekukan di bawah `research/benchmarks-2026/studies/publishers-vs-smb-ai-bots/summary.json` dalam repositori produk. Kolam perangkakan yang dikongsi berada di `research/benchmarks-2026/pool/results.jsonl`. Kami tidak menerbitkan senarai lead atau e-mel. Apabila anda memetik sesuatu angka, namakan tajuk kajian, bulan (Disember 2026), dan **n** yang dicetak di sebelah angka itu.

Alat percuma berkaitan di SEOExpress.ai: [penyemak robots.txt perangkak AI](/tools/robots-checker), [penjana llms.txt](/tools/llms-txt-generator), dan [penjana penanda skema](/tools/schema-generator). Panduan Learn berkaitan termasuk [perangkak AI dan robots.txt](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), dan [penanda skema](/learn/schema-markup-guide).

## Kesimpulan

Penerbit dan kedai PKS tidak menyekat perangkak AI pada kadar yang sama. Dalam kajian rintis ini (**35** penerbit vs **100** PKS), gunakan jadual apabila anda menjelaskan mengapa robots.txt “lalai media” adalah tampalan yang buruk untuk kedai yang mahu rujukan AI.
