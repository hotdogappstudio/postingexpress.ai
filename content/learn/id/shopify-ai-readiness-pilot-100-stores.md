---
title: "Kami memeriksa 100 toko Shopify bertanda Hong Kong untuk kesiapan pencarian AI"
description: "Studi percontohan orisinal: 100 toko Shopify dari direktori publik Hong Kong diperiksa untuk OAI-SearchBot, GPTBot, llms.txt, dan schema di beranda, lengkap dengan metodologi dan batasan yang disampaikan apa adanya."
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Dalam studi percontohan 100 toko ini, 0% memblokir OAI-SearchBot (pencarian ChatGPT) di robots.txt."
  - "3% memblokir GPTBot; 4% tidak punya llms.txt; 7% tidak memiliki schema yang terdeteksi di beranda."
  - "Pengaturan bawaan platform Shopify kini menyediakan Agent Instructions di /llms.txt untuk banyak toko yang lebih besar."
  - "Akses teknis crawler tidak sama dengan direkomendasikan: Anda tetap perlu mengukur sebutan AI secara terpisah."
faq:
  - q: "Apakah memblokir GPTBot menyembunyikan toko dari pencarian ChatGPT?"
    a: "Tidak dengan sendirinya. OpenAI mendokumentasikan OAI-SearchBot untuk pencarian ChatGPT dan GPTBot untuk pelatihan. Dalam studi percontohan ini, kami hanya menganggap blokir OAI-SearchBot sebagai “sulit muncul di pencarian ChatGPT”."
  - q: "Apakah 100 toko sudah cukup?"
    a: "Ini adalah sumber primer tahap percontohan, bukan sensus. Kami menyebutkan kerangka sampel (daftar StoreDetector bertanda Hong Kong) dan bahwa sebagian kandidat tidak dapat dibaca karena batas laju permintaan."
  - q: "Apakah Anda memakai AI berbayar untuk menilai toko?"
    a: "Tidak. Pekerjaan massal ini hanya mengunduh beranda, robots.txt, dan llms.txt, yaitu jenis pemeriksaan gratis yang sama dengan alat publik kami."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "Lihat apakah robots.txt Anda mengizinkan GPTBot, OAI-SearchBot, dan crawler AI lainnya."
  button: "Buka pemeriksa robots.txt gratis"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "755d1d549fde9e62"
translatedFromCard: "2b1a7fdb7057788a"
---

Kami menjalankan **pemeriksaan teknis percontohan** pada 100 toko Shopify aktif yang bertanda Hong Kong di sebuah direktori toko publik. Pertanyaannya sederhana: berapa banyak yang tampak “tak terlihat” oleh ChatGPT berdasarkan tiga sinyal yang sudah diukur oleh pemindai kami, yaitu aturan crawler di robots.txt, file `llms.txt`, dan markup schema di beranda.

Jawaban singkatnya bukan judul berita yang menakutkan. **Tidak satu pun dari 100 toko memblokir OAI-SearchBot**, crawler yang didokumentasikan OpenAI untuk pencarian ChatGPT. Beberapa toko masih memblokir GPTBot (pelatihan), beberapa tidak punya schema di beranda, dan beberapa tidak punya `llms.txt`. Sebagian besar sampel sudah mengizinkan crawler yang terkait ChatGPT dan menyediakan data terstruktur.

Ini adalah studi percontohan, bukan sensus seluruh toko Shopify di Asia. Angka di bawah hanya berasal dari toko yang dapat kami baca sepenuhnya.

::stat-row
---
items:
  - value: "0%"
    label: "Porsi studi percontohan 100 toko yang memblokir OAI-SearchBot (pencarian ChatGPT) di robots.txt."
    source: "Studi percontohan kesiapan AI SEOExpress.ai, Desember 2026 (n=100 toko Shopify)"
  - value: "3%"
    label: "Porsi yang memblokir GPTBot (crawler pelatihan OpenAI)."
    source: "Studi percontohan kesiapan AI SEOExpress.ai, Desember 2026 (n=100)"
  - value: "7%"
    label: "Porsi tanpa markup schema yang terdeteksi di beranda."
    source: "Studi percontohan kesiapan AI SEOExpress.ai, Desember 2026 (n=100)"
---
::

## Apa yang kami ukur

Kami memakai ulang pemeriksaan gratis yang hanya menggunakan HTTP, sama seperti di balik alat publik dan pemindaian sebelum daftar kami, tanpa panggilan AI berbayar dan tanpa laporan GEO lengkap untuk pelanggan.

| Sinyal | Cara kami membacanya | Mengapa penting |
|---|---|---|
| **OAI-SearchBot** | Aturan robots.txt untuk jalur beranda | Crawler OpenAI untuk menemukan situs yang dikutip di pencarian ChatGPT |
| **GPTBot** | Pembaca robots.txt yang sama | Pengumpulan data pelatihan dan model, keputusan yang terpisah dari pencarian |
| **ChatGPT-User** | Pembaca robots.txt yang sama | Mengambil halaman saat seseorang meminta ChatGPT membukanya |
| **llms.txt** | GET `/llms.txt`; dihitung ada jika isinya bukan HTML dan lebih dari 20 karakter | Peta teks biasa yang dibaca sebagian agen; belum semua penyedia besar mengonfirmasi penggunaannya |
| **Schema** | JSON-LD `@type` dan microdata `itemtype` di beranda | Membantu mesin memahami bisnis, produk, dan pertanyaan umum |

Dalam studi ini, “sulit muncul di pencarian ChatGPT” berarti **OAI-SearchBot diblokir**. Memblokir GPTBot saja tidak dianggap tak terlihat di pencarian ChatGPT. Hal ini sesuai dengan pemisahan yang didokumentasikan OpenAI antara crawler pelatihan dan crawler pencarian, serta tips yang sudah kami tampilkan di produk.

## Cara kami menyusun sampel

1. Mengambil domain kandidat dari [daftar Shopify Hong Kong StoreDetector](https://storedetector.com/shopify-stores/hong-kong) yang terbuka untuk publik (tabel berperingkat trafik per pertengahan Desember 2026).
2. Memeriksa setiap kandidat dengan skrip massal kami (`scripts/benchmark-ai-readiness.mjs`): beranda, robots.txt, llms.txt, deteksi Shopify, dan jenis schema.
3. Mempertahankan toko yang dikonfirmasi sebagai **Shopify** oleh detektor platform dan berandanya dapat dibaca.
4. Menetapkan **100** toko pertama yang terkonfirmasi Shopify, sesuai urutan kandidat, sebagai sampel percontohan.

Tanda negara berasal dari direktori, bukan dari kami yang menebak pasar dari TLD. Beberapa merek dalam daftar itu berjualan ke luar negeri; anggap “bertanda Hong Kong” sebagai kerangka sampel, bukan bukti bahwa setiap penjual hanya toko lokal.

::callout{type="warning" title="Batasan studi percontohan"}
Kami tidak dapat memasukkan semua kandidat: sebagian host membatasi laju atau menantang pengambilan otomatis (HTTP 429). Studi percontohan ini adalah 100 toko Shopify pertama yang dapat kami baca sepenuhnya, bukan undian acak dari lebih dari 12.000 toko bertanda Hong Kong dalam indeks tersebut. Hasilnya mungkin condong ke toko yang melayani crawler yang sopan.
::

## Hasil

### Crawler ChatGPT

| Bot | Diizinkan | Diblokir |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

Jadi dalam sampel yang dapat dibaca ini, **akses pencarian ChatGPT hampir tidak pernah dimatikan di robots.txt**. Celah yang tersisa ada di tempat lain: kualitas konten, kutipan, dan apakah asisten AI benar-benar menyebut merek tersebut saat orang bertanya. Itulah yang diukur oleh pemindaian visibilitas AI lengkap, bukan studi percontohan teknis ini.

### llms.txt

| Ada | Tidak ada |
|---|---|
| 96 (96%) | 4 (4%) |

Pemeriksaan acak menunjukkan banyak file berupa “**Agent Instructions**” gaya Shopify untuk agen belanja (Shop skill / UCP), bukan llms.txt merek yang ditulis sendiri. Menurut definisi kami, itu tetap respons `/llms.txt` yang nyata. Ini juga berarti pengaturan bawaan platform kini mengerjakan banyak hal yang dulu sering dilewati penjual kecil.

Belum semua penyedia AI besar mengonfirmasi bahwa mereka memakai llms.txt saat menjawab pertanyaan. Anggap file yang hilang sebagai perbaikan murah, bukan bukti bahwa Anda tak terlihat.

### Schema di beranda

| Ditemukan jenis schema apa pun | Tidak ditemukan |
|---|---|
| 93 (93%) | 7 (7%) |

Sebagian besar toko sudah menampilkan setidaknya JSON-LD Organization (atau yang serupa). Sebagian kecil yang tidak punya schema di beranda adalah kekurangan teknis yang lebih jelas dalam studi percontohan ini.

### Gabungan “lemah di ketiganya”

**0 dari 100** toko memblokir OAI-SearchBot **dan** tidak punya llms.txt **dan** tidak punya schema. Kombinasi menakutkan itu nyaris tidak muncul dalam sampel ini.

::bar-chart
---
title: "Porsi studi percontohan 100 toko dengan setiap celah"
unit: "%"
max: 100
items:
  - label: "Memblokir OAI-SearchBot"
    value: 0
  - label: "Memblokir GPTBot"
    value: 3
  - label: "Tidak ada llms.txt"
    value: 4
  - label: "Tidak ada schema di beranda"
    value: 7
source: "Studi percontohan kesiapan AI SEOExpress.ai, Desember 2026 (n=100 toko Shopify)"
---
::

## Artinya bagi penjual Shopify

1. **Jangan berasumsi robots.txt adalah masalah utama Anda dengan ChatGPT.** Dalam studi percontohan ini, hal itu jarang terjadi. Tetap verifikasi dengan pemeriksa, karena pengaturan bawaan dan aplikasi bisa berubah.
2. **Periksa GPTBot secara terpisah** jika Anda ingin menolak pemakaian data untuk pelatihan. Tiga toko memblokirnya sambil tetap membuka akses bagi crawler pencarian.
3. **Pastikan schema ada di beranda yang sebenarnya**, bukan hanya di layar pengaturan aplikasi. Tujuh toko tidak memiliki schema yang dapat kami deteksi.
4. **Kini llms.txt sudah banyak dijumpai di toko Shopify yang lebih besar**, sering kali lewat file agen dari platform. Jika toko Anda belum punya, buat satu; jika isinya masih umum, Anda tetap bisa memperbaiki ringkasan dan tautannya.
5. **Kesiapan teknis ≠ rekomendasi.** Mengizinkan crawler dan menyediakan schema tidak menjamin ChatGPT akan menyebut nama Anda. Ukur sebutan dengan daftar prompt yang tetap atau pemindaian visibilitas.

## Cara memeriksa toko Anda sendiri

- [Pemeriksa robots.txt untuk bot AI](/tools/robots-checker): GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, dan lainnya
- [Generator llms.txt](/tools/llms-txt-generator)
- [Generator markup schema](/tools/schema-generator)
- Bacaan pendukung: [crawler AI mana yang perlu diizinkan](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), [panduan markup schema](/learn/schema-markup-guide)

## Catatan metodologi

- **Tanggal crawl:** 16–17 Desember 2026 (UTC).
- **Pembaca:** logika robots.txt yang sama dengan pemeriksa gratis kami (aturan grup dan kecocokan terpanjang ala RFC); deteksi Shopify dari HTML dan header beranda (serta DNS bila perlu); schema dari JSON-LD dan microdata beranda.
- **Tanpa OpenRouter dan tanpa crawl seluruh situs** untuk studi ini: hanya sinyal tingkat beranda.
- **Keterulangan:** metrik agregat dibekukan di `research/ai-readiness-2026/summary.json` dalam repositori produk. Kami tidak memublikasikan daftar calon pelanggan atau email.

Kami berencana memperbesar sampel hingga sekitar ~500 toko dengan skrip yang sama dan memublikasikan pembaruan jika komposisi celahnya berubah.

## Kesimpulan

Bagi jurnalis dan pengelola bisnis yang mencari sumber primer: **dari 100 toko Shopify bertanda Hong Kong yang dapat dibaca dan kami periksa pada Desember 2026, 0% memblokir crawler pencarian ChatGPT, 3% memblokir GPTBot, 4% tidak punya llms.txt, dan 7% tidak punya schema di beranda.** Cerita menariknya bukan “semua orang tak terlihat”, melainkan “standar dasar di Shopify terus naik, sehingga pembeda bergeser ke konten, kutipan, dan sebutan AI yang terukur.”
