---
title: "Audit kualitas llms.txt: ada tidak sama dengan berguna"
description: "Studi percontohan mengklasifikasikan 200 file llms.txt live: 64.5% gaya agen Shopify, 32.5% peta merek."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "64.5% file sampel tampak seperti instruksi agen Shopify."
  - "32.5% tampak seperti peta gaya merek."
  - "25% pool live yang lebih luas tidak punya llms.txt."
  - "Kehadiran bukan bukti bahwa penyedia memakai file itu."
faq:
  - q: "Apakah llms.txt agen Shopify “buruk”?"
    a: "Itu tetap file yang nyata. Mungkin lebih membantu agen belanja daripada peta merek yang ditulis tangan. Perbaiki ringkasan dan tautan jika Anda ingin kendali merek."
  - q: "Apakah semua sistem AI membaca llms.txt?"
    a: "Belum semua penyedia mengonfirmasi penggunaannya. Anggap itu kejelasan opsional, bukan jaminan peringkat."
related: ["llms-txt-explained", "ai-crawlers-robots-txt", "schema-markup-guide"]
cta:
  text: "Buat llms.txt yang lebih jelas untuk halaman penting Anda."
  button: "Buka generator llms.txt gratis"
  to: "/tools/llms-txt-generator"
editor: true
translatedFrom: "5a0295610fc9a229"
translatedFromCard: "c81b1d9d12bf080c"
---

Banyak situs kini mengembalikan sesuatu di `/llms.txt`. **Kehadiran bukan kualitas.** Kami mengklasifikasikan hingga 200 file live dari crawl kami menjadi instruksi agen gaya Shopify, peta merek, boilerplate pendek, dan lainnya.

::stat-row
---
items:
  - value: "64.5%"
    label: "Porsi file llms.txt sampel yang tampak seperti bawaan Shopify / instruksi agen."
    source: "Audit kualitas llms.txt SEOExpress.ai, Desember 2026 (n=200)"
  - value: "32.5%"
    label: "Porsi yang tampak seperti peta gaya merek (heading + tautan / daftar halaman)."
    source: "Audit kualitas llms.txt SEOExpress.ai, Desember 2026 (n=200)"
  - value: "0%"
    label: "Porsi yang berupa boilerplate sangat pendek."
    source: "Audit kualitas llms.txt SEOExpress.ai, Desember 2026 (n=200)"
---
::

## Klasifikasi (n=200 file yang ada)

| Kelas | Porsi |
|---|---:|
| Shopify / instruksi agen | 64.5% |
| Peta gaya merek | 32.5% |
| Boilerplate pendek | 0% |
| Lainnya | 3% |

Di pool live yang lebih luas (544 situs), **25%** tidak punya `llms.txt` yang memenuhi definisi kami.

::callout{type="warning" title="Apa yang tidak dibuktikan llms.txt"}
Belum semua penyedia AI besar mengonfirmasi bahwa mereka memakai llms.txt saat menjawab pertanyaan. File yang kuat tetap kemenangan kejelasan yang murah; file yang hilang bukan bukti Anda tak terlihat.
::

## Artinya bagi Anda

1. **Jika Anda di Shopify, periksa apakah file Anda stub agen generik** sebelum merayakan “kami punya llms.txt.”
2. **Peta merek harus mencantumkan halaman yang benar-benar ingin Anda prioritaskan untuk asisten.**
3. **Boilerplate pendek jarang membantu** selain mencentang kotak.
4. **Buat dan sunting** — lalu periksa ulang URL live.

## Cara memperbaikinya

- [Generator llms.txt](/tools/llms-txt-generator)
- Panduan: [penjelasan llms.txt](/learn/llms-txt-explained)

## Catatan metodologi

- Ada = isi non-HTML lebih dari 20 karakter di `/llms.txt`.
- Kelas adalah aturan heuristik kata kunci / struktur pada teks isi (bukan nilai editorial manusia).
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

Metrik agregat untuk studi ini dibekukan di `research/benchmarks-2026/studies/llms-txt-quality-audit/summary.json` dalam repositori produk. Pool crawl bersama ada di `research/benchmarks-2026/pool/results.jsonl`. Kami tidak memublikasikan daftar calon pelanggan atau email. Saat mengutip angka, sebutkan judul studi, bulannya (Desember 2026), dan **n** yang tercetak di samping angka tersebut.

Alat gratis terkait di SEOExpress.ai: [pemeriksa robots.txt crawler AI](/tools/robots-checker), [generator llms.txt](/tools/llms-txt-generator), dan [generator markup schema](/tools/schema-generator). Panduan Learn terkait meliputi [crawler AI dan robots.txt](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), dan [markup schema](/learn/schema-markup-guide).

## Kesimpulan

Di antara **200** file `llms.txt` live dalam studi percontohan ini, **64.5%** tampak seperti bawaan agen Shopify dan **32.5%** tampak seperti peta merek. Kutip campuran kelasnya, bukan hanya “ada / tidak ada.”
