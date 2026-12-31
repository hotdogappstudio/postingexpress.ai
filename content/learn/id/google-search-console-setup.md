---
title: "Cara menyiapkan Google Search Console, langkah demi langkah"
description: "Tambahkan situs web Anda ke Google Search Console, verifikasi kepemilikan, kirim peta situs, dan minta halaman diindeks di Shopify, Wix, atau WordPress."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Google Search Console adalah alat gratis dari Google yang menunjukkan pencarian apa saja yang membawa orang ke situs web Anda. Menyiapkannya hanya butuh sekitar 15 menit."
  - "Ada empat langkah: tambahkan situs web Anda, buktikan bahwa Anda pemiliknya, kirimkan peta situs (sitemap), dan minta Google mengindeks halaman-halaman terpenting Anda."
  - "Di Shopify dan Wix, peta situs berada di /sitemap.xml. Di WordPress, alamatnya /wp-sitemap.xml, atau /sitemap_index.xml jika peta situsnya dibuat oleh plugin SEO."
  - "Lakukan ini sebelum menghubungkan Search Console ke PostingExpress.ai, dan masuklah dengan akun Google yang sama, supaya kami bisa membaca angka Google Anda yang sebenarnya."
faq:
  - q: "Apakah Google Search Console gratis?"
    a: "Ya. Gratis untuk situs web apa pun, dan Anda hanya memerlukan akun Google."
  - q: "Apakah saya perlu Search Console agar situs web saya muncul di Google?"
    a: "Tidak. Google bisa menemukan situs web tanpa Search Console. Dengan Search Console, Anda bisa melihat apa yang ditemukan Google, memberi tahu Google tentang peta situs Anda, dan meminta agar sebuah halaman diindeks lebih cepat."
  - q: "Berapa lama sampai angkanya muncul?"
    a: "Menurut Google, data mulai muncul beberapa hari setelah Anda menambahkan situs web. Situs web baru yang pengunjungnya masih sedikit mungkin hanya menampilkan sangat sedikit data pada awalnya."
  - q: "Sebaiknya saya memilih properti “Domain” atau properti “URL prefix” (Awalan URL)?"
    a: "Keduanya bisa dipakai dengan PostingExpress.ai. Properti “URL prefix” lebih mudah diverifikasi di Shopify, Wix, dan WordPress. Properti “Domain” mencakup semua versi alamat Anda, tetapi Anda harus menambahkan sebuah record DNS di perusahaan tempat Anda membeli domain."
  - q: "Di mana peta situs saya?"
    a: "Di Shopify dan Wix, tambahkan /sitemap.xml di akhir alamat situs web Anda. Di WordPress, coba /wp-sitemap.xml, atau /sitemap_index.xml jika Anda memakai Yoast SEO atau Rank Math."
  - q: "Apa yang dilakukan PostingExpress.ai dengan Search Console saya?"
    a: "Hanya membaca angka Anda: klik, seberapa sering Anda ditampilkan, serta pencarian dan halaman di baliknya. PostingExpress.ai tidak pernah mengubah apa pun di Search Console Anda."
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "Belum yakin apa yang dilihat Google di situs web Anda hari ini? Tempel tautan Anda dan dapatkan pemeriksaan gratis."
  button: "Periksa situs saya gratis"
translatedFrom: "3d81ed17df11b69b"
---

**Google Search Console** adalah alat gratis dari Google untuk pemilik situs web. Alat ini menunjukkan pencarian apa saja yang membawa orang ke situs web Anda, seberapa sering halaman Anda muncul di Google, dan apakah Google kesulitan membaca salah satu halaman itu. Panduan ini menuntun Anda dari nol sampai semuanya siap dipakai dalam empat langkah, lalu menunjukkan cara menghubungkannya ke PostingExpress.ai.

Jika dasbor Anda bertanya “sudah menyiapkan Google Search Console?”, inilah halaman yang perlu Anda ikuti. Setelah sampai di langkah terakhir, kembalilah ke dasbor dan tekan Hubungkan.

## Yang Anda perlukan sebelum memulai

| Yang Anda perlukan | Alasannya |
|---|---|
| Akun Google | Search Console terikat pada sebuah akun Google. Akun Gmail gratis sudah cukup. |
| Situs web yang sudah dipublikasikan | Google tidak bisa memverifikasi situs web yang tersembunyi di balik kata sandi atau halaman “segera hadir”. |
| Akses ke admin situs web Anda | Untuk menempelkan satu baris kode pendek dari Google, atau memasang plugin. |
| Alamat situs web Anda yang persis | Dengan `https://` dan dengan atau tanpa `www`, persis seperti yang tampil di bilah alamat browser. |

::callout{type="tip"}
Gunakan akun Google yang akan terus dipakai usaha Anda. Jika desainer atau agensi menyiapkannya dengan akun mereka sendiri, minta mereka menambahkan Anda sebagai pemilik setelahnya.
::

## Langkah 1: Tambahkan situs web Anda sebagai properti

Search Console menyebut setiap situs web sebagai “properti”.

::process-steps
---
items:
  - title: "Buka Search Console"
    body: "Buka search.google.com/search-console dan masuk dengan akun Google Anda."
  - title: "Tekan “Add property” (Tambahkan properti)"
    body: "Tombolnya ada di daftar properti di kiri atas. Saat Anda pertama kali masuk, Google langsung menampilkan formulirnya."
  - title: "Pilih jenis properti"
    body: "Google menawarkan dua jenis: “Domain” dan “URL prefix” (Awalan URL). Tabel di bawah membantu Anda memilih."
  - title: "Ketik alamat situs web Anda"
    body: "Untuk “URL prefix”, ketik alamat lengkap dengan https://. Untuk “Domain”, ketik namanya saja, misalnya example.com."
  - title: "Tekan “Continue” (Lanjutkan)"
    body: "Google kini menampilkan beberapa cara untuk membuktikan bahwa situs web itu milik Anda. Itulah langkah 2."
---
::

| | URL prefix | Domain |
|---|---|---|
| **Yang Anda ketik** | `https://www.example.com` | `example.com` |
| **Yang dicakup** | Hanya alamat yang diawali persis seperti itu | Semua versi: dengan dan tanpa `www`, `http` dan `https` |
| **Cara verifikasi** | Beberapa cara, termasuk satu baris kode di situs web Anda | Hanya lewat sebuah record DNS di perusahaan tempat Anda membeli domain |
| **Paling cocok untuk** | Pemilik situs Shopify, Wix, dan WordPress yang ingin cara cepat | Pemilik yang bisa mengubah pengaturan domainnya |

Kedua jenis bisa dipakai dengan PostingExpress.ai. Jika ragu, pilih “URL prefix” dan ketik alamatnya persis seperti yang ditampilkan browser saat Anda membuka beranda situs Anda.

## Langkah 2: Buktikan bahwa situs web itu milik Anda

Google memerlukan bukti sebelum menampilkan angka sebuah situs web kepada Anda. Cara memberikannya bergantung pada platform yang dipakai untuk membuat situs web Anda.

### Shopify

Toko Anda harus sudah terbuka untuk umum lebih dulu: Google tidak bisa memverifikasi toko yang masih meminta kata sandi kepada pengunjung.

::process-steps
---
items:
  - title: "Salin tag HTML"
    body: "Di layar verifikasi Google untuk properti “URL prefix”, buka “HTML tag” (Tag HTML) dan tekan “Copy” (Salin). Biarkan halaman ini tetap terbuka."
  - title: "Buka kode tema Anda"
    body: "Di admin Shopify Anda, buka “Online Store”. Di samping tema Anda, buka menunya dan pilih “Edit code”."
  - title: "Tempelkan tag"
    body: "Di folder “Layout”, buka theme.liquid. Tempelkan tag itu di baris kosong tepat di bawah tag pembuka head, lalu tekan “Save”."
  - title: "Tekan “Verify” (Verifikasi)"
    body: "Kembali ke Search Console dan tekan “Verify”. Jika Google menampilkan pesan kesalahan, tunggu 15 menit lalu tekan “Verify” lagi."
---
::

### Wix

Wix mensyaratkan paket Premium dan domain Anda sendiri yang sudah terhubung sebelum sebuah situs web bisa diverifikasi di Google.

- **Cara cepat:** di dasbor Wix Anda, buka “SEO Setup Checklist”, selesaikan langkah pertamanya, lalu tekan **“Connect to Google”**. Wix menambahkan situs web Anda ke Search Console dan mengirimkan peta situs untuk Anda, jadi Anda bisa melewati langkah 3.
- **Secara manual:** di layar verifikasi Google untuk properti “URL prefix”, buka **“HTML tag”** dan salin tagnya. Di dasbor Wix Anda, buka **“SEO & GEO”**, gulir ke **“Tools and settings”**, pilih **“Site Verification”**, buka **Google Search Console**, tempelkan tagnya, lalu tekan **“Save”**. Kembali ke Search Console dan tekan **“Verify”**.

### WordPress

- **Cara cepat:** pasang plugin gratis **Site Kit by Google** (“Plugins”, lalu “Add New”, lalu cari Site Kit). Buka Site Kit, tekan **“Sign in with Google”**, lalu ikuti langkah-langkahnya. Plugin ini membuktikan bahwa situs web itu milik Anda dan menambahkannya ke Search Console untuk Anda.
- **Secara manual:** di layar verifikasi Google untuk properti “URL prefix”, buka **“HTML tag”** dan salin tagnya. Sebagian besar plugin SEO, termasuk Yoast SEO dan Rank Math, punya kolom untuk kode verifikasi Google di pengaturannya. Tempelkan di sana, simpan, lalu tekan **“Verify”** di Search Console.

### Situs web lainnya

Jika Anda bisa mengedit kode beranda situs Anda, tambahkan properti “URL prefix” dan buka “HTML tag”: tempelkan tag itu di dalam bagian head pada beranda, publikasikan, lalu tekan “Verify”.

Jika tidak bisa, pilih properti “Domain”. Google memberi Anda sepotong teks pendek yang disebut TXT record. Masuk ke akun Anda di perusahaan tempat Anda membeli domain, tambahkan record itu ke pengaturan DNS domain Anda, lalu tekan “Verify”. Menurut Google, record baru bisa memerlukan waktu hingga dua atau tiga hari sampai terbaca, jadi coba lagi keesokan harinya jika gagal.

::callout{type="warning"}
Biarkan tag atau record itu tetap di tempatnya setelah Anda terverifikasi. Google memeriksanya lagi dari waktu ke waktu, dan Anda akan kehilangan akses jika tag atau record itu hilang.
::

## Langkah 3: Kirimkan peta situs Anda

Peta situs (sitemap) adalah file yang berisi daftar halaman situs web Anda. Mengirimkannya berarti memberi tahu Google di mana file itu berada. Anda tidak perlu mengunggah apa pun.

### Temukan alamat peta situs Anda

| Situs web Anda dibuat dengan | Peta situs biasanya berada di |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress, tanpa plugin SEO | `/wp-sitemap.xml` |
| WordPress, dengan Yoast SEO atau Rank Math | `/sitemap_index.xml` |
| Lainnya | Coba `/sitemap.xml` lebih dulu |

Tambahkan akhiran itu ke alamat situs web Anda lalu buka di browser, misalnya `https://www.example.com/sitemap.xml`. Jika Anda melihat daftar tautan, itulah peta situs Anda.

Masih belum yakin? Periksa situs web Anda dengan [Pemeriksa robots.txt untuk bot AI](/tools/robots-checker) kami yang gratis. Jika situs web Anda mencantumkan peta situsnya, hasilnya menampilkan alamat itu di bawah “Sitemap yang tercantum”.

### Kirimkan peta situsnya

::process-steps
---
items:
  - title: "Buka “Sitemaps”"
    body: "Di Search Console, pilih “Sitemaps” (Peta situs) di menu sebelah kiri, di bawah “Indexing” (Pengindeksan)."
  - title: "Ketik alamat peta situs"
    body: "Di kolom bernama “Add a new sitemap” (Tambahkan peta situs baru), ketik akhiran yang Anda temukan, misalnya sitemap.xml. Google mengisi bagian awal alamatnya untuk Anda."
  - title: "Tekan “Submit” (Kirim)"
    body: "Peta situs itu muncul di daftar di bawahnya. Statusnya berubah menjadi “Success” (Berhasil) setelah Google membacanya, dan itu bisa memakan waktu beberapa hari."
---
::

Ini cukup dilakukan satu kali. Shopify, Wix, dan WordPress memperbarui peta situs dengan sendirinya setiap kali Anda menambahkan halaman, produk, atau postingan blog.

## Langkah 4: Minta Google mengindeks halaman penting Anda

Peta situs memberi tahu Google halaman apa saja yang ada. Alat “URL Inspection” (Inspeksi URL) memungkinkan Anda memeriksa satu halaman dan meminta Google segera mengunjunginya. Gunakan untuk beranda dan beberapa halaman yang paling penting saja, bukan untuk setiap halaman.

::process-steps
---
items:
  - title: "Tempelkan alamat halaman"
    body: "Tempelkan alamat lengkap halaman itu ke kolom pencarian di bagian atas Search Console, lalu tekan Enter."
  - title: "Baca hasilnya"
    body: "Google menjawab dengan “URL is on Google” (URL ada di Google), atau “URL is not on Google” (URL tidak ada di Google) beserta alasannya."
  - title: "Tekan “Request indexing” (Minta pengindeksan)"
    body: "Google memasukkan halaman itu ke antreannya. Menurut Google, pengindeksan bisa memakan waktu hingga satu atau dua minggu, dan permintaan ini bukan jaminan bahwa halaman itu akan muncul."
---
::

Ulangi langkah yang sama setiap kali Anda menerbitkan halaman baru yang penting atau mengubah sebuah halaman secara besar-besaran.

## Langkah 5: Hubungkan Search Console ke PostingExpress.ai

Sekarang sudah ada data yang bisa dibaca dasbor Anda.

1. Di dasbor PostingExpress.ai Anda, tekan **Hubungkan Search Console** di langkah-langkah penyiapan, atau **Hubungkan** di halaman Integrasi.
2. Pilih akun Google yang sama dengan yang Anda pakai di langkah 1.
3. Di layar izin Google, biarkan kotak Search Console tetap dicentang dan tekan **“Continue”**.

Kami hanya membaca angka Anda. Kami tidak pernah mengubah apa pun di Search Console Anda. Jika Anda ingin tahu informasi apa yang kami kumpulkan dari Anda, [klik di sini](/privacy).

**Propertinya ada di akun Google lain?** Buka Search Console dengan akun pemiliknya, pilih **“Settings”** (Setelan), lalu **“Users and permissions”** (Pengguna dan izin), tekan **“Add user”** (Tambahkan pengguna), dan ketik alamat email akun Google yang Anda hubungkan ke PostingExpress.ai. Izin “Restricted” sudah cukup, karena kami hanya membaca.

## Apa yang bisa diharapkan setelahnya

| Kapan | Yang Anda lihat |
|---|---|
| Hari yang sama | Properti sudah ada dan terverifikasi. Laporan masih kosong. |
| Setelah beberapa hari | Klik dan tayangan pertama muncul di laporan Performance (Performa) di Search Console. |
| Setiap hari setelah itu | Angka Search Console biasanya tertinggal sekitar 2 hari, jadi kunjungan hari ini baru muncul lusa. |
| Di PostingExpress.ai | Halaman Beranda dan halaman Trafik & Pesaing Anda menampilkan 28 hari terakhir: klik, tayangan, pencarian teratas, dan halaman teratas. |

## Jika ada yang tidak beres

| Masalah | Kemungkinan penyebab | Yang perlu dilakukan |
|---|---|---|
| Verifikasi gagal | Tag belum ada di beranda yang sudah tayang, atau situs web tersembunyi di balik kata sandi | Publikasikan situs web, tunggu 15 menit, tekan “Verify” lagi |
| Peta situs bertuliskan “Couldn't fetch” (Tidak dapat mengambil) | Alamatnya salah, atau situs web memblokir Google | Buka alamat peta situs di browser Anda. Jika terbuka, tunggu beberapa hari: Google akan mencoba lagi dengan sendirinya |
| Halaman “Sitemaps” tidak mengizinkan Anda mengirim | Anda adalah pengguna properti itu, bukan pemilik | Minta pemilik untuk mengirimkannya, atau menjadikan Anda pemilik |
| PostingExpress.ai mengatakan situs web Anda tidak ada di Search Console | Anda menghubungkan akun Google yang berbeda dari akun pemilik properti | Hubungkan lagi dengan akun yang benar, atau tambahkan akun Anda di “Users and permissions” |
| Semua sudah disiapkan tetapi angkanya nol | Situs webnya masih baru, atau Google belum menampilkannya di pencarian mana pun | Beri waktu beberapa minggu, dan teruslah menerbitkan halaman yang bermanfaat |

## Daftar periksa penyiapan Anda

::checklist
---
title: "Google Search Console, siap dipakai"
items:
  - "Situs web saya sudah ditambahkan sebagai properti dan berstatus terverifikasi."
  - "Tag atau record verifikasi masih ada di tempatnya."
  - "Peta situs saya sudah dikirim dan statusnya “Success”."
  - "Saya sudah meminta Google mengindeks beranda dan halaman-halaman terpenting saya."
  - "Search Console sudah terhubung ke PostingExpress.ai dengan akun Google yang sama."
---
::

## Langkah selanjutnya

Search Console menampilkan kunjungan yang datang dari Google. Untuk melihat semua kunjungan, termasuk yang dikirim asisten AI kepada Anda, [siapkan juga Google Analytics 4](/learn/google-analytics-4-setup). Untuk memahami arti angka-angkanya, baca [Apa itu SEO?](/learn/what-is-seo). Belum memakai PostingExpress.ai? [Pemeriksaan situs web gratis](/free-check) menunjukkan bagaimana Google dan asisten AI melihat situs Anda saat ini.
