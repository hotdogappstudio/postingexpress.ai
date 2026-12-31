---
title: "Panduan SEO dan GEO untuk WordPress dan WooCommerce"
description: "Tingkatkan SEO WordPress dan visibilitas AI: hubungkan blog Anda ke PostingExpress.ai tanpa plugin, gunakan bersama Yoast atau Rank Math, dan atur penerbitan."
level: intermediate
topic: ecommerce
published: "2026-12-08"
updated: "2026-12-14"
readMinutes: 6
paths: ["platform:3"]
takeaways:
  - "WordPress memberi Anda kendali paling besar, tetapi SEO-nya bergantung pada pengaturan, plugin, dan hosting yang Anda pilih dan rawat sendiri."
  - "Gunakan satu plugin SEO (Yoast SEO, Rank Math, atau All in One SEO), tema yang cepat, dan hosting yang bagus, serta jaga agar semuanya selalu diperbarui."
  - "Toko WooCommerce memerlukan deskripsi produk yang unik, schema produk, teks alt, dan panduan membeli."
  - "PostingExpress.ai tidak memerlukan plugin: Anda menghubungkan blog dengan kata sandi aplikasi WordPress, lalu menempelkan judul dan deskripsi yang kami tulis ke plugin SEO Anda sendiri."
faq:
  - q: "Apakah bisa dipakai bersama caching halaman?"
    a: "Ya. Artikel diterbitkan sebagai postingan WordPress biasa, jadi plugin caching Anda memperlakukannya seperti postingan yang Anda tulis sendiri."
  - q: "Bisakah saya membatalkan artikel atau perbaikan?"
    a: "Ya. Artikel yang sudah terbit adalah postingan WordPress biasa yang bisa Anda edit, batalkan penerbitannya, atau hapus di admin WordPress Anda. Perbaikan adalah teks yang Anda tempelkan sendiri, jadi Anda bisa mengembalikannya dengan cara yang sama."
  - q: "Apakah data saya aman?"
    a: "Kata sandi aplikasi bukan kata sandi untuk masuk ke akun Anda. Kata sandi ini hanya bisa dipakai untuk menerbitkan lewat antarmuka WordPress sendiri, Anda bisa mencabutnya kapan saja di profil WordPress Anda, dan kami menyimpannya dalam bentuk terenkripsi."
  - q: "Apa saja yang saya perlukan?"
    a: "Situs WordPress yang di-hosting sendiri dengan alamat https yang aman, dan pengguna WordPress yang diizinkan menerbitkan postingan: “Author”, “Editor”, atau “Administrator”."
  - q: "Apakah bisa dipakai dengan Elementor dan editor blok?"
    a: "Ya. Artikel masuk sebagai postingan biasa, yang bisa Anda buka dan edit di editor apa pun yang dipakai situs Anda."
related: ["shopify-guide", "wix-guide", "schema-markup-guide", "ai-crawlers-robots-txt"]
cta:
  text: "Periksa situs WordPress Anda secara gratis dan lihat apa yang perlu diperbaiki lebih dulu."
  button: "Periksa situs saya gratis"
translatedFrom: "17e448e4c43a696f"
---

Banyak sekali situs di web dibangun dengan WordPress, dan WordPress memberi Anda kendali penuh atas SEO. Kendali itu datang bersama tanggung jawab: pilihan Anda soal tema, plugin, dan hosting menentukan seberapa baik kinerja situs Anda. Panduan ini membahas prioritas umum SEO WordPress dan cara menghubungkan PostingExpress.ai.

## Sekilas tentang SEO WordPress

| Area | Pendekatan yang disarankan |
|---|---|
| Plugin SEO | Salah satu dari Yoast SEO, Rank Math, atau All in One SEO (jangan beberapa sekaligus) |
| Tema | Tema yang ringan, cepat, dan ramah seluler |
| Hosting | Hosting yang andal dan cepat dengan HTTPS |
| Permalink | Struktur “Post name” (nama tulisan) agar URL mudah dibaca |
| Caching | Plugin caching untuk meningkatkan kecepatan |
| Gambar | Dikompres, dengan teks alt |
| Peta situs (sitemap) | Dibuat oleh plugin SEO Anda; kirimkan ke Google Search Console: [lihat caranya](/learn/google-search-console-setup) |
| Keamanan | Jaga agar inti WordPress, tema, dan plugin selalu diperbarui; gunakan plugin keamanan dengan hati-hati |
| Schema | Disediakan oleh plugin SEO Anda; tambah jika diperlukan |

## Sebelum memulai

Anda memerlukan situs WordPress yang di-hosting sendiri dengan alamat https yang aman, dan pengguna WordPress yang diizinkan menerbitkan postingan: “Author”, “Editor”, atau “Administrator”. Proses menghubungkan memakan waktu beberapa menit, dan cukup dilakukan satu kali.

## Langkah 1: Hubungkan blog Anda

[Pemeriksaan gratis untuk situs WordPress Anda](/free-check) hanya memerlukan alamatnya. Menghubungkan adalah langkah yang membuat PostingExpress.ai bisa menerbitkan artikel ke blog WordPress Anda. Tidak ada plugin yang perlu dipasang: Anda melakukannya satu kali, dari Integrasi di dasbor Anda, dengan kata sandi aplikasi. [Halaman Integrasi](/integrations) membandingkan apa yang Anda dapatkan di setiap platform.

::process-steps
---
items:
  - title: "Buka profil Anda"
    body: "Masuk ke admin WordPress Anda, lalu buka “Users”, kemudian “Profile”. Untuk menerbitkan sebagai pengguna lain, buka “Users”, lalu “Edit” untuk pengguna tersebut."
  - title: "Buat kata sandi aplikasi"
    body: "Gulir ke “Application Passwords”, ketik nama PostingExpress, lalu tekan “Add New Application Password”."
  - title: "Salin kata sandinya"
    body: "Salin kata sandi yang ditampilkan WordPress. Ini bukan kata sandi untuk masuk ke akun Anda."
  - title: "Tempelkan ke PostingExpress.ai"
    body: "Di dasbor Anda, buka Integrasi, pilih WordPress, lalu masukkan alamat blog Anda, nama pengguna WordPress Anda, dan kata sandi aplikasi."
---
::

::callout{type="tip"}
Kata sandi aplikasi hanya bisa dipakai untuk menerbitkan lewat antarmuka WordPress sendiri. Anda bisa mencabutnya kapan saja di tempat yang sama, dan kami menyimpannya dalam bentuk terenkripsi.
::

## Langkah 2: Bekerja bersama plugin SEO Anda

Sudah memakai Yoast SEO, Rank Math, atau All in One SEO? Pertahankan. PostingExpress.ai tidak menambahkan apa pun ke situs Anda yang bisa bentrok dengannya: Anda menempelkan judul dan deskripsi yang kami tulis ke kolom-kolom plugin SEO Anda sendiri. Untuk melihat seperti apa saran-saran itu, buka [contoh laporan SEO dan GEO](/results).

| Plugin SEO | Yang ditanganinya | Catatan |
|---|---|---|
| Yoast SEO | Judul, deskripsi, peta situs, schema | Banyak dipakai |
| Rank Math | Sama, dengan lebih banyak opsi schema bawaan | Alternatif yang populer |
| All in One SEO | Sama | Pilihan mapan lainnya |

Gunakan satu saja pada satu waktu, karena beberapa plugin sekaligus bisa menghasilkan tag dan schema ganda.

## Langkah 3: Atur penerbitan

- Setiap artikel mendapat tanggal di kalender Anda. Di Pengaturan, pilih apakah artikel baru menunggu persetujuan Anda atau terbit sendiri pada tanggalnya.
- Anda bisa mengedit artikel mana pun sebelum diterbitkan.
- Artikel diterbitkan dengan gambarnya sebagai gambar unggulan, atas nama pengguna WordPress yang Anda pakai untuk menghubungkan.
- Berapa banyak artikel yang ditulis untuk Anda setiap bulan bergantung pada paket Anda: lihat [paket dan harga](/pricing).

## Langkah 4: Toko WooCommerce

Jika Anda berjualan dengan WooCommerce, halaman produk perlu perhatian ekstra.

| Tugas | Mengapa ini membantu |
|---|---|
| Deskripsi produk dan kategori yang lebih baik dan ditulis untuk pencarian | Teks yang unik dan berguna, bukan salinan dari pemasok |
| Teks alt untuk setiap foto produk | Pencarian gambar dan aksesibilitas |
| Schema produk dengan harga, stok, dan ulasan | Berpeluang tampil di hasil pencarian yang lebih kaya dan memberi fakta yang lebih jelas bagi AI |
| Panduan membeli yang menautkan ke produk Anda | Menangkap pencarian “terbaik” dan pencarian perbandingan |
| Struktur kategori yang rapi | Membantu perayap dan pembeli |
| Halaman produk yang cepat | Pengalaman dan konversi yang lebih baik |

## Daftar periksa kesiapan AI untuk WordPress

::checklist
---
title: "Bersiap untuk asisten AI"
items:
  - "Pastikan robots.txt Anda serta plugin keamanan atau CDN apa pun tidak memblokir perayap pencarian AI."
  - "Tambahkan schema untuk organisasi atau bisnis lokal Anda, produk, dan FAQ."
  - "Tulis bagian FAQ yang menjawab pertanyaan nyata pelanggan dalam teks biasa."
  - "Tampilkan nama penulis, tanggal, dan detail kontak di konten Anda."
  - "Jaga agar nama, alamat, dan nomor telepon Anda sama persis di situs Anda dan di Google Business Profile."
  - "Pertimbangkan menambahkan llms.txt setelah hal-hal dasar selesai."
---
::

## Perbaikan WordPress diurutkan menurut manfaatnya

Skornya adalah penilaian redaksi kami atas kemungkinan dampak dibanding upayanya untuk situs WordPress kecil pada umumnya, bukan data hasil pengukuran.

::ranking-table
---
title: "Perbaikan SEO WordPress untuk situs kecil (penilaian redaksi)"
scoreLabel: "Prioritas"
headers: ["Dampak", "Upaya", "Biaya"]
rows:
  - name: "Pastikan “Discourage search engines” (halangi mesin pencari) tidak dicentang dan tidak ada yang memblokir perayap"
    score: 98
    cells: ["Sangat tinggi", "Rendah", "Gratis"]
  - name: "Pertahankan satu plugin SEO dan beri setiap halaman penting judul dan deskripsi yang unik"
    score: 92
    cells: ["Tinggi", "Rendah", "Gratis"]
  - name: "Gunakan tema yang cepat, hosting berkualitas, dan plugin caching"
    score: 86
    cells: ["Tinggi", "Sedang", "Gratis hingga biaya hosting"]
  - name: "Beralih ke permalink “Post name” (dengan pengalihan jika situsnya sudah lama)"
    score: 76
    cells: ["Sedang", "Rendah hingga sedang", "Gratis"]
  - name: "Kompres gambar dan tambahkan teks alt"
    score: 74
    cells: ["Sedang", "Sedang", "Gratis hingga rendah"]
  - name: "Hapus atau beri noindex pada halaman tag dan arsip yang tipis"
    score: 66
    cells: ["Sedang", "Rendah", "Gratis"]
  - name: "Jaga agar inti WordPress, tema, dan plugin selalu diperbarui"
    score: 64
    cells: ["Sedang (keamanan dan kecepatan)", "Rendah", "Gratis"]
  - name: "Tambahkan schema organisasi atau bisnis lokal, plus schema produk untuk WooCommerce"
    score: 62
    cells: ["Sedang", "Rendah", "Gratis"]
---
::

## Memilih tema

Tema menentukan kecepatan, tata letak di ponsel, dan kerapian HTML. Bandingkan beberapa calon sebelum Anda memutuskan.

| Pertanyaan | Tanda baik | Tanda peringatan |
|---|---|---|
| **Seberapa berat temanya?** | Ringan; berjalan dengan sedikit plugin tambahan | Perlu banyak add-on untuk fitur dasar |
| **Desain seluler** | Tampil bagus dan dimuat cepat di ponsel | Tata letak yang dirancang untuk desktop lalu dipersempit |
| **Kecepatan halaman** | Lulus Core Web Vitals pada demonya (ujilah) | Demo lambat dengan slider dan animasi |
| **Pembaruan** | Diperbarui secara rutin oleh pengembangnya | Tidak diperbarui selama setahun atau lebih |
| **Page builder** | Kode keluaran yang rapi | Puluhan wrapper bertumpuk untuk tiap elemen |
| **Schema dan plugin SEO** | Bekerja dengan plugin SEO Anda | Menambahkan schema sendiri yang bentrok |

## Audit plugin

Setiap plugin menambah kode, risiko, dan kadang tag ganda. Tinjau plugin Anda dua kali setahun.

| Jenis plugin | Simpan berapa? | Yang diperiksa |
|---|---|---|
| **SEO** | Satu | Tidak ada plugin kedua yang menulis judul atau peta situs |
| **Caching** | Satu | Cache dibersihkan saat halaman berubah |
| **Keamanan** | Satu | Tidak memblokir perayap mesin pencari atau perayap AI |
| **Kompresi gambar** | Satu | Unggahan baru dikompres secara otomatis |
| **Page builder** | Satu, jika perlu | Kode keluarannya rapi dan cepat |
| **Lainnya** | Sesedikit mungkin | Hapus yang tidak Anda pakai |

## Rencana WordPress 30 hari

| Minggu | Fokus | Hasil |
|---|---|---|
| **1** | Periksa pengaturan perayap; pilih satu plugin SEO; atur judul dan deskripsi untuk lima halaman teratas | Terlihat dan jelas |
| **2** | Kecepatan: caching, kompresi gambar, tinjauan tema, pembersihan plugin | Situs yang lebih cepat |
| **3** | Permalink, halaman tipis, schema, bagian FAQ, detail penulis dan kontak | Struktur dan kepercayaan |
| **4** | Hubungkan PostingExpress.ai; mulai menerbitkan; tambahkan situs ke Search Console; periksa akses perayap AI | Pertumbuhan berkelanjutan siap berjalan |

## Masalah umum SEO WordPress

| Masalah | Mengapa penting | Perbaikan |
|---|---|---|
| Dua plugin SEO aktif | Tag ganda atau bentrok | Pertahankan satu |
| “Discourage search engines” dicentang | Memblokir pengindeksan sepenuhnya | Hapus centangnya di Settings, Reading (Pengaturan, Membaca) |
| Tema lambat atau terlalu banyak plugin | Pengalaman halaman yang buruk | Sederhanakan dan gunakan cache |
| Permalink default (?p=123) | URL tidak mudah dibaca | Gunakan “Post name” |
| Plugin usang | Risiko keamanan dan bug | Perbarui secara rutin |
| Halaman tag dan kategori yang tipis | Halaman bernilai rendah ikut terindeks | Beri noindex atau perbaiki |

## Pertanyaan umum

**Apakah bisa dipakai bersama caching halaman?** Ya. Artikel diterbitkan sebagai postingan WordPress biasa, jadi plugin caching Anda memperlakukannya seperti postingan yang Anda tulis sendiri.

**Bisakah saya membatalkan artikel atau perbaikan?** Ya. Artikel yang sudah terbit adalah postingan WordPress biasa yang bisa Anda edit, batalkan penerbitannya, atau hapus di admin WordPress Anda. Perbaikan adalah teks yang Anda tempelkan sendiri, jadi Anda bisa mengembalikannya dengan cara yang sama.

**Apakah data saya aman?** Kata sandi aplikasi bukan kata sandi untuk masuk ke akun Anda. Kata sandi ini hanya bisa dipakai untuk menerbitkan lewat antarmuka WordPress sendiri, Anda bisa mencabutnya kapan saja di profil WordPress Anda, dan kami menyimpannya dalam bentuk terenkripsi.

## Langkah selanjutnya

Hubungkan blog Anda, tinjau daftar tugas pertama, dan tempelkan perbaikan pertama. Lalu baca [perayap AI dan robots.txt](/learn/ai-crawlers-robots-txt) dan [panduan markup schema](/learn/schema-markup-guide).
