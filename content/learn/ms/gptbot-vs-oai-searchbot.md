---
title: "GPTBot vs OAI-SearchBot: betapa kerap laman mengelirukan latihan dan carian"
description: "Kajian rintis (n=500): 3% menyekat GPTBot sambil membenarkan OAI-SearchBot."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "3% menyekat GPTBot sambil membenarkan OAI-SearchBot (n=500)."
  - "1.8% menyekat OAI-SearchBot."
  - "Penolakan GPTBot bukan sama dengan bersembunyi daripada carian ChatGPT."
  - "Senarai templat “sekat AI” sering mengabaikan pemisahan itu."
faq:
  - q: "Adakah menyekat GPTBot menyembunyikan saya daripada carian ChatGPT?"
    a: "Tidak dengan sendirinya. OpenAI mendokumenkan OAI-SearchBot untuk carian ChatGPT dan GPTBot untuk latihan."
  - q: "Bagaimana dengan ChatGPT-User?"
    a: "Token itu digunakan apabila seseorang meminta ChatGPT membuka halaman. Kami melaporkannya secara berasingan dalam jadual."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "Lihat keputusan GPTBot dan OAI-SearchBot untuk domain anda."
  button: "Buka penyemak robots.txt percuma"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "d837fdb30de67550"
translatedFromCard: "33e31839d1716c7e"
---

OpenAI mendokumenkan **GPTBot** untuk latihan / pengumpulan data model dan **OAI-SearchBot** untuk mencari halaman yang boleh dipetik dalam carian ChatGPT. Pengendali masih mencampuradukkan keduanya dalam robots.txt. Kami mengukur betapa kerap pemisahan itu muncul dalam perangkakan campuran laman langsung.

::stat-row
---
items:
  - value: "3%"
    label: "Bahagian yang menyekat GPTBot sambil masih membenarkan OAI-SearchBot."
    source: "Kajian rintis GPTBot vs OAI-SearchBot SEOExpress.ai, Disember 2026 (n=500)"
  - value: "1.8%"
    label: "Bahagian yang menyekat OAI-SearchBot (perangkak carian ChatGPT)."
    source: "Kajian rintis GPTBot vs OAI-SearchBot SEOExpress.ai, Disember 2026 (n=500)"
  - value: "4.8%"
    label: "Bahagian yang menyekat GPTBot (perangkak latihan)."
    source: "Kajian rintis GPTBot vs OAI-SearchBot SEOExpress.ai, Disember 2026 (n=500)"
---
::

## Keputusan (n=500)

| Corak | Bahagian |
|---|---:|
| Kedua-duanya dibenarkan | 95.2% |
| Menyekat GPTBot, membenarkan OAI-SearchBot | 3% |
| Menyekat OAI-SearchBot, membenarkan GPTBot | 0% |
| Kedua-duanya disekat | 1.8% |
| Menyekat ChatGPT-User | 2.2% |

::bar-chart
---
title: "Corak perangkak OpenAI"
unit: "%"
max: 100
items:
  - label: "Kedua-duanya dibenarkan"
    value: 95.2
  - label: "Sekat GPTBot sahaja"
    value: 3
  - label: "Sekat OAI-SearchBot sahaja"
    value: 0
  - label: "Kedua-duanya disekat"
    value: 1.8
source: "Kajian rintis GPTBot vs OAI-SearchBot SEOExpress.ai, Disember 2026 (n=500)"
---
::

## Maksudnya

1. **Menyekat GPTBot sahaja tidak bermakna anda menolak carian ChatGPT.**
2. **Jika anda mahu ditemui dalam carian ChatGPT, pantau OAI-SearchBot**, bukan hanya GPTBot.
3. **ChatGPT-User** ialah token ketiga — mengambil halaman apabila seseorang meminta ChatGPT membukanya.
4. **Senarai “sekat semua AI” yang disalin tampal** sering meruntuhkan perbezaan ini.

## Cara menyemak

- [Penyemak robots.txt perangkak AI](/tools/robots-checker) — GPTBot, OAI-SearchBot, ChatGPT-User dan banyak lagi
- Panduan: [perangkak AI mana yang patut dibenarkan](/learn/ai-crawlers-robots-txt)

## Nota metodologi

- Kolam campuran sehingga 500 laman langsung daripada perdagangan, penerbit dan senarai terpilih.
- Keputusan robots.txt laluan laman utama menggunakan logik yang sama seperti penyemak percuma kami.
- Tiada OpenRouter.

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

Metrik agregat untuk kajian ini dibekukan di bawah `research/benchmarks-2026/studies/gptbot-vs-oai-searchbot/summary.json` dalam repositori produk. Kolam perangkakan yang dikongsi berada di `research/benchmarks-2026/pool/results.jsonl`. Kami tidak menerbitkan senarai lead atau e-mel. Apabila anda memetik sesuatu angka, namakan tajuk kajian, bulan (Disember 2026), dan **n** yang dicetak di sebelah angka itu.

Alat percuma berkaitan di SEOExpress.ai: [penyemak robots.txt perangkak AI](/tools/robots-checker), [penjana llms.txt](/tools/llms-txt-generator), dan [penjana penanda skema](/tools/schema-generator). Panduan Learn berkaitan termasuk [perangkak AI dan robots.txt](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), dan [penanda skema](/learn/schema-markup-guide).

## Kesimpulan

Dalam kajian rintis **n=500** ini, **3%** menyekat latihan (GPTBot) sambil membiarkan carian ChatGPT (OAI-SearchBot) terbuka — corak yang sepadan dengan pemisahan yang didokumenkan OpenAI. Petik jadual apabila anda menjelaskan perbezaan itu.
