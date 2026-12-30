---
title: "Adopsi schema FAQ dan HowTo di blog WordPress dan Shopify"
description: "Studi percontohan: FAQPage di blog yang ditemukan — WordPress 1.9% (n=52), Shopify 0.7% (n=150)."
level: intermediate
topic: content
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "FAQ WordPress di URL blog: 1.9% (n=52)."
  - "FAQ Shopify di URL blog: 0.7% (n=150)."
  - "FAQ/HowTo di beranda tetap jarang."
  - "Hanya tandai FAQ dan how-to yang benar-benar ada di halaman."
faq:
  - q: "Bagaimana jika situs tidak punya blog?"
    a: "Kami tetap menghitungnya dalam n. Blog ditemukan akan lebih rendah; tingkat schema blog dihitung dari sampel platform penuh."
  - q: "Apakah schema FAQ menjamin AI Overviews?"
    a: "Tidak. Itu bisa membantu mesin memahami konten tanya-jawab; kutipan bergantung pada banyak faktor lain."
related: ["schema-markup-guide", "query-fan-out-ai-overviews", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Tambahkan FAQ atau HowTo JSON-LD di tempat yang cocok dengan halaman Anda."
  button: "Buka generator schema gratis"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "a3ea22a096c6070c"
translatedFromCard: "2f9640902a5f2344"
---

Markup FAQPage dan HowTo sering disebut dalam daftar periksa “kesiapan AI Overview”. Kami mencari tipe itu di **beranda** dan di **URL blog yang dapat ditemukan** untuk sampel WordPress dan Shopify.

::stat-row
---
items:
  - value: "1.9%"
    label: "Situs WordPress dengan FAQPage di URL blog yang ditemukan."
    source: "Studi percontohan schema FAQ/HowTo SEOExpress.ai, Desember 2026 (n=52 WordPress)"
  - value: "0.7%"
    label: "Situs Shopify dengan FAQPage di URL blog yang ditemukan."
    source: "Studi percontohan schema FAQ/HowTo SEOExpress.ai, Desember 2026 (n=150 Shopify)"
  - value: "17.3%"
    label: "Situs WordPress dengan Article/BlogPosting di URL blog yang ditemukan."
    source: "Studi percontohan schema FAQ/HowTo SEOExpress.ai, Desember 2026 (n=52)"
---
::

## WordPress (n=52)

| Sinyal | Porsi |
|---|---:|
| URL blog ditemukan | 88.5% |
| FAQPage di beranda | 13.5% |
| HowTo di beranda | 0% |
| FAQPage di URL blog | 1.9% |
| HowTo di URL blog | 1.9% |
| Article/BlogPosting di URL blog | 17.3% |

## Shopify (n=150)

| Sinyal | Porsi |
|---|---:|
| URL blog ditemukan | 90.7% |
| FAQPage di beranda | 3.3% |
| HowTo di beranda | 0.7% |
| FAQPage di URL blog | 0.7% |
| HowTo di URL blog | 0% |
| Article/BlogPosting di URL blog | 17.3% |

::bar-chart
---
title: "FAQPage di URL blog yang ditemukan"
unit: "%"
max: 100
items:
  - label: "WordPress"
    value: 1.9
  - label: "Shopify"
    value: 0.7
source: "Studi percontohan schema FAQ/HowTo SEOExpress.ai, Desember 2026"
---
::

## Artinya bagi Anda

1. **Markup FAQ di beranda jarang** — letakkan schema FAQ di halaman yang benar-benar menjawab pertanyaan.
2. **Schema Article di blog lebih umum daripada FAQ/HowTo** di banyak sampel.
3. **Jangan menciptakan markup HowTo** di tempat yang tidak ada konten langkah demi langkah.
4. **Data terstruktur mendukung kejelasan**; itu tidak menjamin kutipan AI Overview.

## Alat

- [Generator markup schema](/tools/schema-generator)
- Panduan: [markup schema](/learn/schema-markup-guide), [query fan-out](/learn/query-fan-out-ai-overviews)

## Catatan metodologi

- Probe blog mencoba jalur umum (`/blog`, `/blogs/news`, …) dan beberapa tautan beranda.
- Jika tidak ada URL blog yang menjawab, metrik schema blog tetap nol untuk situs itu.
- Tanpa OpenRouter.

## Cara membaca studi percontohan ini

Anggap setiap persentase sebagai potret **situs yang dapat kami baca sepenuhnya**, bukan sensus internet. Host yang membatasi laju, menantang, atau menolak pengambilan otomatis tidak masuk penyebut. Bias itu biasanya menguntungkan situs yang sudah menjawab crawler yang sopan — berguna bagi pengelola yang ingin garis dasar teknis yang adil, dan tidak jujur jika seseorang berpura-pura angka ini menggambarkan setiap toko di suatu pasar.

Saat dua platform atau pasar berdampingan, bandingkan **sinyal yang sama** (misalnya blokir GPTBot), jangan mencampur aturan crawler dengan opini kualitas konten. Seri riset ini sengaja tetap di lapisan HTTP yang sudah ditampilkan alat gratis kami: putusan robots.txt, kehadiran `llms.txt` dan kelas kualitas sederhana, jenis schema beranda (dan kadang blog), deklarasi sitemap, serta atribut bahasa. Kami tidak bertanya kepada model berbayar apakah suatu merek “pantas” dikutip.

Jika sebuah kolom menunjukkan **n** yang kecil, sebutkan itu saat mengutip. Sel Wix atau penerbit yang bersifat arah tetap layak dipublikasikan dengan ukuran sampel yang jujur; tidak layak dijadikan klaim viral tentang seluruh platform.

## Mengapa sinyal ini tetap penting untuk GEO

Optimasi mesin generatif bukan hanya daftar prompt dan sebutan merek. Asisten yang menjelajah atau mengambil data tetap harus **mengambil** halaman, membaca struktur, dan memutuskan apakah bisnisnya jelas. Aturan robots.txt bisa diam-diam mengeluarkan Anda dari crawler berorientasi pencarian sambil tetap membuka crawler pelatihan — atau sebaliknya. Schema Organization yang hilang tidak akan memblokir crawl, tetapi menghapus label yang mudah dibaca mesin tentang siapa Anda. File `llms.txt` kosong atau boilerplate tidak akan meruntuhkan peringkat sendirian; itu tetap tempat murah untuk mengarahkan agen ke halaman yang Anda pedulikan.

Tidak satu pun perbaikan ini menggantikan visibilitas AI yang terukur (prompt tetap, sebutan pesaing, pelacakan kutipan). Perbaikan itu menghilangkan gol bunuh diri. Studi dalam seri ini ada agar jurnalis, agensi, dan pengelola bisa mengutip **sumber primer**, bukan mendaur ulang anekdot.

## Apa yang tidak kami ukur

- Crawl seluruh situs, konten yang hanya dirender JavaScript, atau halaman yang memerlukan login
- Apakah ChatGPT, Claude, Perplexity, atau Google AI Overviews benar-benar menyebut suatu merek
- Kualitas konten, narasi E-E-A-T, atau profil backlink
- Iklan berbayar, kehadiran di app store, atau listing marketplace
- Sidik jari vendor CDN atau WAF yang tepat (kami hanya menggambarkan pengelompokan robots.txt)

Jika Anda butuh data sebutan, jalankan pemindaian visibilitas atau panel prompt tetap. Jika Anda butuh bantuan salinan di halaman, itu pekerjaan produk yang berbeda dari studi percontohan HTTP ini.

## Daftar periksa praktis setelah membaca angkanya

1. Buka `/robots.txt` live Anda dan pastikan GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, dan Google-Extended sesuai niat Anda.
2. Ambil `/llms.txt` sendiri. Jika belum ada, buat satu. Jika isinya stub agen generik, tambahkan ringkasan nyata dan URL penting Anda.
3. Lihat sumber beranda untuk JSON-LD. Pastikan Organization (atau LocalBusiness) setidaknya ada; tambahkan Product/FAQ/HowTo hanya di tempat konten halaman mendukungnya.
4. Pastikan setiap baris `Sitemap:` mengembalikan HTTP 200 di host yang tepat yang Anda deklarasikan.
5. Tetapkan `html lang` dengan sengaja. Tambahkan hreflang hanya jika Anda benar-benar punya varian lokal.
6. Periksa ulang setelah setiap plugin keamanan, preset CDN “AI bot”, atau perubahan tema — itulah momen blokir templat muncul.

## Keterulangan dan kutipan

Metrik agregat untuk studi ini dibekukan di `research/benchmarks-2026/studies/faq-howto-schema-adoption/summary.json` dalam repositori produk. Pool crawl bersama ada di `research/benchmarks-2026/pool/results.jsonl`. Kami tidak memublikasikan daftar calon pelanggan atau email. Saat mengutip angka, sebutkan judul studi, bulannya (Desember 2026), dan **n** yang tercetak di samping angka tersebut.

Alat gratis terkait di SEOExpress.ai: [pemeriksa robots.txt crawler AI](/tools/robots-checker), [generator llms.txt](/tools/llms-txt-generator), dan [generator markup schema](/tools/schema-generator). Panduan Learn terkait meliputi [crawler AI dan robots.txt](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), dan [markup schema](/learn/schema-markup-guide).

## Kesimpulan

Adopsi FAQ/HowTo di blog yang dapat ditemukan masih terbatas dalam studi percontohan ini (**52** WordPress + **150** Shopify). Kutip tabel platform saat Anda berargumen untuk menandai Q&A dan tutorial yang nyata — bukan untuk menabur schema di mana-mana.
