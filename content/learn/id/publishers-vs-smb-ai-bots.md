---
title: "Siapa yang lebih sering memblokir crawler AI: penerbit atau toko UMKM?"
description: "Studi percontohan: 62.9% penerbit vs 13% toko UMKM memblokir setidaknya satu crawler AI yang kami lacak."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Tingkat blokir AI apa pun penerbit: 62.9% (n=35)."
  - "Tingkat blokir AI apa pun UMKM: 13% (n=100)."
  - "Crawler pelatihan dan pencarian harus diputuskan terpisah."
  - "Menyalin robots.txt penerbit ke toko bisa jadi bawaan yang salah."
faq:
  - q: "Apakah blokir penerbit “salah”?"
    a: "Tidak selalu. Ruang berita sering punya kekhawatiran lisensi dan pelatihan. Toko UMKM biasanya mengoptimalkan penemuan."
  - q: "Apakah Anda menyertakan Googlebot?"
    a: "Kami melaporkan Google-Extended secara terpisah. Rollup AI-apa-pun berfokus pada token berorientasi AI di luar Googlebot/Bingbot klasik."
related: ["ai-crawlers-robots-txt", "which-sources-ai-cites", "measure-ai-visibility"]
cta:
  text: "Periksa aturan izinkan dan blokir untuk crawler AI."
  button: "Buka pemeriksa robots.txt gratis"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "fb9a4b659d8279ef"
translatedFromCard: "c18f1c97a4c6600e"
---

Ruang berita dan penerbit independen sering memperdebatkan crawling AI. Situs Shopify, WordPress, dan Wix UMKM biasanya ingin ditemukan. Kami membandingkan tingkat blokir crawler AI utama di kedua kerangka itu.

::stat-row
---
items:
  - value: "62.9%"
    label: "Penerbit yang memblokir setidaknya satu crawler AI non-Google/Bing yang kami lacak."
    source: "Studi percontohan penerbit vs UMKM SEOExpress.ai, Desember 2026 (n=35 penerbit)"
  - value: "13%"
    label: "Toko UMKM yang memblokir setidaknya satu crawler AI non-Google/Bing yang kami lacak."
    source: "Studi percontohan penerbit vs UMKM SEOExpress.ai, Desember 2026 (n=100 UMKM)"
  - value: "42.9%"
    label: "Tingkat blokir GPTBot penerbit."
    source: "Studi percontohan penerbit vs UMKM SEOExpress.ai, Desember 2026 (n=35)"
---
::

## Tingkat blokir

| Bot | Penerbit (n=35) | Toko UMKM (n=100) |
|---|---:|---:|
| GPTBot | 42.9% | 4% |
| OAI-SearchBot | 25.7% | 3% |
| ClaudeBot | 57.1% | 7% |
| PerplexityBot | 42.9% | 6% |
| Google-Extended | 28.6% | 5% |
| CCBot | 57.1% | 9% |
| Bot AI apa pun yang kami lacak* | 62.9% | 13% |

\*Tidak menghitung Googlebot/Bingbot saja sebagai “blokir AI” dalam rollup AI-apa-pun.

::bar-chart
---
title: "Tingkat blokir GPTBot"
unit: "%"
max: 100
items:
  - label: "Penerbit"
    value: 42.9
  - label: "Toko UMKM"
    value: 4
source: "Studi percontohan penerbit vs UMKM SEOExpress.ai, Desember 2026"
---
::

## Artinya bagi Anda

1. **Insentif penerbit dan UMKM berbeda** — harapkan blokir bot pelatihan lebih tinggi di domain berita.
2. **Toko UMKM yang menyalin robots.txt penerbit** bisa tidak sengaja opt-out dari permukaan jawaban yang mereka inginkan.
3. **Bandingkan GPTBot vs OAI-SearchBot** sebelum menempel daftar “blokir AI.”
4. **Ini akses, bukan kualitas kutipan.**

## Periksa aturan Anda

- [Pemeriksa robots.txt crawler AI](/tools/robots-checker)

## Catatan metodologi

- Kerangka penerbit: domain berita/media terkurasi di pool crawl.
- Kerangka UMKM: deteksi Shopify / WordPress / Wix (dan kerangka bertanda).
- Hanya situs yang dapat dibaca.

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

Metrik agregat untuk studi ini dibekukan di `research/benchmarks-2026/studies/publishers-vs-smb-ai-bots/summary.json` dalam repositori produk. Pool crawl bersama ada di `research/benchmarks-2026/pool/results.jsonl`. Kami tidak memublikasikan daftar calon pelanggan atau email. Saat mengutip angka, sebutkan judul studi, bulannya (Desember 2026), dan **n** yang tercetak di samping angka tersebut.

Alat gratis terkait di SEOExpress.ai: [pemeriksa robots.txt crawler AI](/tools/robots-checker), [generator llms.txt](/tools/llms-txt-generator), dan [generator markup schema](/tools/schema-generator). Panduan Learn terkait meliputi [crawler AI dan robots.txt](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), dan [markup schema](/learn/schema-markup-guide).

## Kesimpulan

Penerbit dan toko UMKM tidak memblokir crawler AI dengan tingkat yang sama. Dalam studi percontohan ini (**35** penerbit vs **100** UMKM), gunakan tabel saat menjelaskan mengapa robots.txt “bawaan media” buruk ditempel ke toko yang menginginkan rujukan AI.
