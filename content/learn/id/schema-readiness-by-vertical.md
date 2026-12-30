---
title: "Kesiapan schema beranda menurut vertikal"
description: "Studi percontohan 138 situs kecantikan, fashion, elektronik, makanan, dan B2B untuk schema Organization, Product, dan FAQ."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Lima vertikal, 138 situs yang dapat dibaca."
  - "Tingkat tanpa schema berbeda menurut vertikal — lihat tabel hasil."
  - "FAQPage di beranda tetap jarang di banyak sampel."
  - "Verifikasi JSON-LD di HTML live, bukan hanya di layar aplikasi."
faq:
  - q: "Apakah Anda merayapi setiap halaman produk?"
    a: "Tidak. Studi percontohan ini hanya schema tingkat beranda."
  - q: "Apakah Product schema yang hilang di beranda adalah kegagalan?"
    a: "Tidak selalu. Banyak merek menempatkan markup Product di URL produk. Organization di beranda adalah celah dasar yang lebih jelas."
related: ["schema-markup-guide", "eeat-explained", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Buat JSON-LD untuk jenis bisnis Anda."
  button: "Buka generator schema gratis"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "9835b1fe3f10c5bf"
translatedFromCard: "28374d7d680fcea6"
---

Kami memeriksa data terstruktur beranda untuk lima vertikal — **kecantikan, fashion, elektronik, makanan, dan B2B** — mencari schema apa pun, Organization/LocalBusiness, Product, dan FAQPage.

::stat-row
---
items:
  - value: "138"
    label: "Situs di lima sampel vertikal dalam studi percontohan ini."
    source: "Studi percontohan schema per vertikal SEOExpress.ai, Desember 2026"
  - value: "5"
    label: "Vertikal yang dibandingkan dengan pemeriksaan schema beranda yang sama."
    source: "Studi percontohan schema per vertikal SEOExpress.ai, Desember 2026"
  - value: "13.6%"
    label: "Tingkat tanpa schema di baris vertikal pertama (lihat tabel lengkap)."
    source: "Studi percontohan schema per vertikal SEOExpress.ai, Desember 2026"
---
::

## Hasil per vertikal

| Vertikal | n | Tanpa schema | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
| beauty | 22 | 13.6% | 77.3% | 9.1% | 0% |
| fashion | 17 | 11.8% | 64.7% | 5.9% | 0% |
| electronics | 28 | 32.1% | 53.6% | 3.6% | 0% |
| food | 21 | 42.9% | 38.1% | 9.5% | 4.8% |
| b2b | 50 | 22% | 66% | 6% | 18% |

\*Kolom Organization mencakup kecocokan tipe LocalBusiness.

::bar-chart
---
title: "Porsi tanpa schema beranda"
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
source: "Studi percontohan schema per vertikal SEOExpress.ai, Desember 2026"
---
::

## Artinya bagi Anda

1. **Blog vertikal dapat mengutip kolom tanpa schema** saat mengatakan “X% merek Y tidak mengirim JSON-LD beranda.”
2. **Product schema di beranda tidak wajib** untuk setiap bisnis — tetapi kejelasan Organization biasanya wajib.
3. **FAQPage di beranda masih jarang** di banyak sampel; letakkan FAQ di tempat pertanyaan berada.
4. **Buat markup, lalu verifikasi di HTML live.**

## Alat

- [Generator markup schema](/tools/schema-generator)
- Panduan: [panduan markup schema](/learn/schema-markup-guide)

## Catatan metodologi

- Hanya JSON-LD dan microdata beranda (bukan setiap URL produk).
- Tanda vertikal berasal dari daftar terkurasi kami di pool crawl.
- Hanya situs yang dapat dibaca; n bervariasi saat lebih sedikit kandidat yang menjawab.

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

Metrik agregat untuk studi ini dibekukan di `research/benchmarks-2026/studies/schema-readiness-by-vertical/summary.json` dalam repositori produk. Pool crawl bersama ada di `research/benchmarks-2026/pool/results.jsonl`. Kami tidak memublikasikan daftar calon pelanggan atau email. Saat mengutip angka, sebutkan judul studi, bulannya (Desember 2026), dan **n** yang tercetak di samping angka tersebut.

Alat gratis terkait di SEOExpress.ai: [pemeriksa robots.txt crawler AI](/tools/robots-checker), [generator llms.txt](/tools/llms-txt-generator), dan [generator markup schema](/tools/schema-generator). Panduan Learn terkait meliputi [crawler AI dan robots.txt](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), dan [markup schema](/learn/schema-markup-guide).

## Kesimpulan

Di antara **138** situs, adopsi schema beranda masih bervariasi menurut vertikal. Gunakan tabel sebagai studi percontohan yang dapat dikutip, bukan klaim tentang setiap merek di tiap industri.
