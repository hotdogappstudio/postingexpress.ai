---
title: "Cara menyiapkan Google Analytics 4, langkah demi langkah"
description: "Buat properti Google Analytics 4, tambahkan situs web sebagai aliran data, pasang tag di Shopify, Wix, atau WordPress, lalu pastikan kunjungan terhitung."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 7
paths: ["platform:7"]
takeaways:
  - "Google Analytics 4 (GA4) adalah alat gratis dari Google yang menghitung setiap kunjungan ke situs web Anda dan menunjukkan dari mana asal tiap kunjungan."
  - "Ada empat langkah: buat properti, tambahkan situs web Anda sebagai aliran data web, pasang tag Google, dan periksa laporan Realtime."
  - "Analytics hanya menghitung kunjungan sejak hari tag dipasang. Kunjungan sebelum itu tidak bisa ditampilkan, jadi siapkan sedini mungkin."
  - "Ketik alamat situs web Anda dengan tepat saat membuat aliran data: PostingExpress.ai menemukan properti Anda berdasarkan alamat itu."
faq:
  - q: "Apakah Google Analytics 4 gratis?"
    a: "Ya. Versi standarnya gratis, dan itu sudah mencukupi semua kebutuhan usaha kecil."
  - q: "Apa perbedaan Search Console dan Analytics?"
    a: "Search Console menunjukkan apa yang terjadi di Google sebelum klik: pencarian apa saja yang menampilkan situs web Anda. Analytics menunjukkan apa yang terjadi setelahnya: setiap kunjungan, baik dari Google, media sosial, asisten AI, email, maupun dari mana saja."
  - q: "Apa itu Measurement ID?"
    a: "Measurement ID (ID Pengukuran) adalah kode aliran data web Anda. Kode ini diawali dengan G- dan inilah yang Anda tempelkan ke Shopify, Wix, atau plugin WordPress agar kunjungan dikirim ke properti Anda."
  - q: "Seberapa cepat saya akan melihat kunjungan?"
    a: "Menurut Google, pengumpulan data bisa memerlukan waktu hingga 30 menit untuk dimulai. Laporan Realtime menampilkan kunjungan dalam hitungan menit, sedangkan laporan lengkap bisa memerlukan 24 sampai 48 jam."
  - q: "Bisakah saya melihat kunjungan dari sebelum tag dipasang?"
    a: "Tidak. Analytics mulai menghitung pada hari tag dipasang."
  - q: "Apa yang dilakukan PostingExpress.ai dengan Analytics saya?"
    a: "Hanya membaca angka Anda: kunjungan, dari mana asalnya, dan berapa banyak yang datang dari asisten AI seperti ChatGPT dan Perplexity. PostingExpress.ai tidak pernah mengubah apa pun di Analytics Anda."
related: ["google-search-console-setup", "measure-ai-visibility", "what-is-seo", "seo-vs-geo"]
cta:
  text: "Ingin tahu bagaimana situs web Anda terlihat di mata Google dan asisten AI hari ini? Tempel tautan Anda dan dapatkan pemeriksaan gratis."
  button: "Periksa situs saya gratis"
translatedFrom: "d16e692037b40dd3"
---

**Google Analytics 4**, atau GA4, adalah alat gratis dari Google yang menghitung kunjungan ke situs web Anda dan menunjukkan dari mana asal tiap kunjungan: Google, media sosial, email, atau asisten AI seperti ChatGPT. Panduan ini menuntun Anda dari nol sampai semuanya siap dipakai dalam empat langkah, lalu menunjukkan cara menghubungkannya ke PostingExpress.ai.

Jika dasbor Anda bertanya “sudah menyiapkan Google Analytics 4?”, inilah halaman yang perlu Anda ikuti. Setelah sampai di langkah terakhir, kembalilah ke dasbor dan tekan Hubungkan.

## Search Console atau Analytics: mana yang saya perlukan?

Keduanya. Masing-masing menjawab pertanyaan yang berbeda, dan satu kali masuk dengan Google menghubungkan keduanya ke PostingExpress.ai.

| | Google Search Console | Google Analytics 4 |
|---|---|---|
| **Yang dihitung** | Pencarian di Google yang menampilkan situs web Anda | Setiap kunjungan ke situs web Anda, dari mana pun |
| **Menampilkan kunjungan dari asisten AI** | Tidak | Ya |
| **Perlu kode di situs web Anda** | Hanya sekali, untuk membuktikan bahwa Anda pemiliknya | Ya, tag Google di setiap halaman |
| **Mulai menghitung** | Saat Anda menambahkan situs web ke dalamnya | Saat tag dipasang |

Jika Anda belum menyiapkan Search Console, ikuti juga [panduan Search Console kami](/learn/google-search-console-setup).

## Yang Anda perlukan sebelum memulai

| Yang Anda perlukan | Alasannya |
|---|---|
| Akun Google | Analytics terikat pada sebuah akun Google. Sebisa mungkin, gunakan akun yang sama dengan Search Console. |
| Situs web yang sudah dipublikasikan | Tag di situs web yang tersembunyi tidak punya kunjungan untuk dihitung. |
| Akses ke admin situs web Anda | Untuk menempelkan Measurement ID (ID Pengukuran) Anda, atau memasang plugin. |
| Alamat situs web Anda yang persis | Alamat ini dimasukkan ke aliran data di langkah 2. |

## Langkah 1: Buat akun dan properti

Di Analytics, “akun” adalah usaha Anda dan “properti” adalah satu situs web.

::process-steps
---
items:
  - title: "Buka Google Analytics"
    body: "Buka analytics.google.com dan masuk. Saat pertama kali, tekan “Start measuring” (Mulai mengukur). Jika Anda sudah punya akun, buka “Admin”, tekan “Create” (Buat), lalu pilih “Property” (Properti)."
  - title: "Beri nama akun"
    body: "Gunakan nama usaha Anda. Biarkan kotak-kotak berbagi data apa adanya, atau hapus centang pada yang tidak Anda inginkan. Lewati bagian ini jika Anda sudah punya akun."
  - title: "Beri nama properti"
    body: "Gunakan nama situs web Anda. Pilih zona waktu dan mata uang Anda: laporan mengikuti zona waktu yang Anda pilih di sini."
  - title: "Ceritakan tentang usaha Anda"
    body: "Pilih industri dan ukuran usaha Anda, lalu tujuan Anda memakai Analytics. Pilihan ini hanya mengubah laporan mana yang ditampilkan Google lebih dulu."
  - title: "Tekan “Create”"
    body: "Setujui persyaratan Google. Setelah itu Google meminta Anda menambahkan aliran data, dan itulah langkah 2."
---
::

## Langkah 2: Tambahkan situs web Anda sebagai aliran data web

Aliran data (data stream) adalah sumber datangnya kunjungan. Untuk situs web, namanya aliran web.

::process-steps
---
items:
  - title: "Pilih “Web”"
    body: "Google menawarkan aplikasi iOS, aplikasi Android, dan Web. Pilih “Web”."
  - title: "Ketik alamat situs web Anda"
    body: "Ketik alamat yang dipakai pengunjung Anda, misalnya www.example.com, dan beri nama aliran itu, misalnya “Situs web saya”."
  - title: "Biarkan “Enhanced measurement” tetap aktif"
    body: "“Enhanced measurement” (Pengukuran yang ditingkatkan) menghitung tampilan halaman, guliran, dan klik pada tautan keluar untuk Anda, tanpa perlu pengaturan tambahan."
  - title: "Tekan “Create stream”"
    body: "Google menampilkan detail aliran itu. Salin Measurement ID: kode ini diawali dengan G-."
---
::

::callout{type="warning"}
Periksa alamat di aliran data, jangan sampai ada salah ketik. PostingExpress.ai menelusuri properti Analytics Anda untuk mencari properti yang aliran webnya memakai alamat situs web Anda. Jika alamatnya berbeda, kami tidak bisa menemukannya.
::

Untuk menemukan Measurement ID lagi nanti, buka **“Admin”**, lalu **“Data streams”** (Aliran data), dan tekan aliran Anda.

## Langkah 3: Pasang tag Google di situs web Anda

Tag adalah potongan kode kecil yang memberi tahu Analytics tentang setiap kunjungan. Cara menambahkannya bergantung pada platform yang dipakai untuk membuat situs web Anda.

### Shopify

::process-steps
---
items:
  - title: "Pasang Google & YouTube"
    body: "Di Shopify App Store, cari Google & YouTube lalu pasang. Ini aplikasi gratis milik Google sendiri."
  - title: "Mulai penyiapan Analytics"
    body: "Buka aplikasi itu dari “Sales channels”. Di bagian yang menanyakan apakah Anda hanya ingin menyiapkan Google Analytics 4, tekan “Get started”."
  - title: "Pilih properti Anda"
    body: "Masuk dengan akun Google dari langkah 1, pilih properti Anda dari daftar, tekan “Connect”, lalu “Confirm”."
---
::

Toko Anda harus terbuka untuk umum: menurut Shopify, Analytics tidak bisa menghitung kunjungan selama toko masih dalam mode privat (private mode).

### Wix

Wix mensyaratkan paket Premium dan domain Anda sendiri yang sudah terhubung sebelum bisa mengirim kunjungan ke Analytics.

::process-steps
---
items:
  - title: "Buka “Marketing Integrations”"
    body: "Di dasbor Wix Anda, buka “Settings” dan pilih “Marketing Integrations”."
  - title: "Hubungkan “Google Tag”"
    body: "Tekan “Connect” di bawah “Google Tag”, lalu “Add Google Tag ID”."
  - title: "Tempelkan Measurement ID Anda"
    body: "Tempelkan kode G- dari langkah 2, tanpa spasi di depannya, lalu tekan “Save”."
---
::

### WordPress

- **Cara cepat:** pasang plugin gratis **Site Kit by Google** (“Plugins”, lalu “Add New”, lalu cari Site Kit). Saat penyiapannya, centang kotak untuk menghubungkan Google Analytics dan pilih properti Anda. Jika Site Kit sudah disiapkan, buka **Site Kit**, lalu **“Settings”**, lalu **“Connect More Services”**.
- **Dengan plugin lain:** banyak plugin SEO dan analitik punya kolom untuk Measurement ID. Tempelkan kode `G-` di sana lalu simpan.

Pakai satu cara saja. Dua tag di situs web yang sama membuat setiap kunjungan terhitung dua kali.

### Situs web lainnya

Di Analytics, buka **“Admin”**, lalu **“Data streams”**, tekan aliran Anda, lalu **“View tag instructions”** (Lihat petunjuk tag) dan **“Install manually”** (Instal secara manual). Salin seluruh potongan kode itu dan tempelkan tepat setelah tag pembuka head di setiap halaman situs web Anda. Jika Anda tidak bisa mengedit kodenya sendiri, kirimkan petunjuk itu kepada siapa pun yang membuat situs web Anda.

## Langkah 4: Periksa apakah sudah berfungsi

1. Buka situs web Anda di tab lain atau di ponsel, lalu buka dua atau tiga halaman.
2. Di Analytics, buka **“Reports”** (Laporan), lalu **“Realtime”**.
3. Dalam beberapa menit, Anda semestinya melihat setidaknya satu pengunjung: itu Anda sendiri.

Menurut Google, pengumpulan data bisa memerlukan waktu hingga 30 menit untuk dimulai setelah tag dipasang, jadi tunggu sebentar sebelum merasa khawatir.

::callout{type="tip"}
Jika situs web Anda menampilkan banner cookie, pengunjung yang tidak menyetujuinya biasanya tidak terhitung. Akibatnya, Analytics menampilkan kunjungan lebih sedikit daripada yang sebenarnya. Itu wajar.
::

## Langkah 5: Hubungkan Analytics ke PostingExpress.ai

1. Di dasbor PostingExpress.ai Anda, tekan **Hubungkan Analytics** di langkah-langkah penyiapan, atau **Hubungkan** di halaman Integrasi.
2. Pilih akun Google yang sama dengan yang Anda pakai di langkah 1.
3. Di layar izin Google, biarkan kotak Analytics tetap dicentang dan tekan **“Continue”** (Lanjutkan).

Proses masuk Google ini sama dengan yang dipakai untuk Search Console, jadi jika Anda membiarkan kedua kotak tetap dicentang, satu kali masuk menghubungkan keduanya. Kami hanya membaca angka Anda. Kami tidak pernah mengubah apa pun di Analytics Anda.

**Propertinya ada di akun Google lain?** Buka Analytics dengan akun pemiliknya, pilih **“Admin”**, lalu **“Property access management”** (Pengelolaan akses properti), tambahkan alamat email akun Google yang Anda hubungkan ke PostingExpress.ai, dan beri peran **“Viewer”**. “Viewer” sudah cukup, karena kami hanya membaca.

## Apa yang bisa diharapkan setelahnya

| Kapan | Yang Anda lihat |
|---|---|
| Dalam 30 menit | Kunjungan Anda sendiri di laporan Realtime. |
| Setelah 24 sampai 48 jam | Hari penuh pertama di laporan standar Analytics. |
| Di PostingExpress.ai | Halaman Trafik & Pesaing Anda menampilkan 28 hari terakhir: setiap kunjungan, dari mana asalnya, dan berapa banyak yang datang dari asisten AI. |
| Tidak akan pernah | Kunjungan dari sebelum tag dipasang. |

## Jika ada yang tidak beres

| Masalah | Kemungkinan penyebab | Yang perlu dilakukan |
|---|---|---|
| “Realtime” tidak menampilkan siapa pun | Tag belum ada di situs web yang sudah tayang, atau Anda menolak banner cookie | Periksa lagi langkah 3, setujui cookie pada kunjungan Anda sendiri, tunggu 30 menit |
| Setiap kunjungan terhitung dua kali | Tag ditambahkan di dua tempat | Pertahankan satu, hapus yang lain |
| PostingExpress.ai tidak bisa menemukan properti untuk situs web Anda | Aliran data memakai alamat yang berbeda, atau propertinya ada di akun Google lain | Perbaiki alamatnya di “Admin”, lalu “Data streams”, atau tambahkan akun Anda sebagai “Viewer” |
| Angkanya jauh lebih rendah daripada perkiraan Anda | Pengunjung yang menolak cookie tidak terhitung | Tidak perlu berbuat apa-apa: bandingkan bulan dengan bulan, bukan dengan alat lain |

## Daftar periksa penyiapan Anda

::checklist
---
title: "Google Analytics 4, siap dipakai"
items:
  - "Saya punya akun Analytics dan satu properti untuk situs web saya."
  - "Aliran data web memakai alamat persis situs web saya."
  - "Tag Google dipasang satu kali, di setiap halaman."
  - "Saya sudah melihat kunjungan saya sendiri di laporan Realtime."
  - "Analytics sudah terhubung ke PostingExpress.ai dengan akun Google yang sama."
---
::

## Langkah selanjutnya

Setelah kedua alat terhubung, dasbor Anda menunjukkan apa yang dicari orang dan apa yang mereka lakukan setelah tiba di situs web Anda. Untuk memantau seberapa sering asisten AI menyebut usaha Anda, hal yang tidak bisa dilihat Analytics, baca [cara mengukur visibilitas AI Anda](/learn/measure-ai-visibility). Belum memakai PostingExpress.ai? Lihat seperti apa dasbor dan laporannya di [contoh laporan SEO dan GEO](/results).
