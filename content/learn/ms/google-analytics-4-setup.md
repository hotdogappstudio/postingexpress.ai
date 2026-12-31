---
title: "Cara menyediakan Google Analytics 4, langkah demi langkah"
description: "Cipta “property” Google Analytics 4, tambah laman web anda sebagai strim data, pasang tag di Shopify, Wix atau WordPress, dan semak bahawa lawatan dikira."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 7
paths: ["platform:7"]
takeaways:
  - "Google Analytics 4 (GA4) ialah alat percuma Google yang mengira setiap lawatan ke laman web anda dan menunjukkan dari mana setiap lawatan itu datang."
  - "Ada empat langkah: cipta “property”, tambah laman web anda sebagai strim data web, pasang tag Google, dan semak laporan “Realtime” (masa nyata)."
  - "Analytics hanya mengira lawatan mulai hari tag itu dipasang. Ia tidak dapat menunjukkan apa-apa sebelum itu, jadi sediakannya seawal mungkin."
  - "Taip alamat laman web anda dengan tepat semasa mencipta strim data: PostingExpress.ai mencari “property” anda berdasarkan alamat itu."
faq:
  - q: "Adakah Google Analytics 4 percuma?"
    a: "Ya. Versi standardnya percuma, dan itu sudah mencukupi untuk perniagaan kecil."
  - q: "Apakah perbezaan antara Search Console dan Analytics?"
    a: "Search Console menunjukkan apa yang berlaku di Google sebelum klik: carian mana yang memaparkan laman web anda. Analytics menunjukkan apa yang berlaku selepas itu: setiap lawatan, daripada Google, media sosial, pembantu AI, e-mel dan mana-mana sumber lain."
  - q: "Apakah itu “Measurement ID”?"
    a: "Ia ialah kod bagi strim data web anda. Ia bermula dengan G- dan inilah yang anda tampal ke dalam Shopify, Wix atau pemalam WordPress supaya lawatan dihantar ke “property” anda."
  - q: "Berapa cepat saya akan nampak lawatan?"
    a: "Menurut Google, pengumpulan data boleh mengambil masa sehingga 30 minit untuk bermula. Laporan “Realtime” menunjukkan lawatan dalam masa beberapa minit, dan laporan penuh boleh mengambil masa 24 hingga 48 jam."
  - q: "Bolehkah saya melihat lawatan sebelum saya memasang tag itu?"
    a: "Tidak. Analytics mula mengira pada hari tag itu dipasang."
  - q: "Apakah yang PostingExpress.ai lakukan dengan Analytics saya?"
    a: "Ia hanya membaca angka anda: lawatan, dari mana datangnya, dan berapa banyak yang datang daripada pembantu AI seperti ChatGPT dan Perplexity. Ia tidak sekali-kali mengubah apa-apa dalam Analytics anda."
related: ["google-search-console-setup", "measure-ai-visibility", "what-is-seo", "seo-vs-geo"]
cta:
  text: "Ingin tahu bagaimana rupa laman web anda di mata Google dan pembantu AI hari ini? Tampal pautan anda dan dapatkan semakan percuma."
  button: "Semak laman web saya percuma"
translatedFrom: "d16e692037b40dd3"
---

**Google Analytics 4**, atau GA4, ialah alat percuma Google yang mengira lawatan ke laman web anda dan menunjukkan dari mana setiap lawatan itu datang: Google, media sosial, e-mel, atau pembantu AI seperti ChatGPT. Panduan ini membimbing anda dari kosong hingga semuanya siap berfungsi dalam empat langkah, kemudian menunjukkan cara menyambungkannya ke PostingExpress.ai.

Jika papan pemuka anda bertanya “sudahkah anda menyediakan Google Analytics 4?”, inilah halaman yang perlu anda ikuti. Kembali ke papan pemuka dan tekan “Sambungkan” apabila anda sampai ke langkah terakhir.

## Search Console atau Analytics: yang mana satu saya perlukan?

Kedua-duanya. Masing-masing menjawab soalan yang berbeza, dan satu log masuk Google menyambungkan kedua-duanya ke PostingExpress.ai.

| | Google Search Console | Google Analytics 4 |
|---|---|---|
| **Apa yang dikiranya** | Carian di Google yang memaparkan laman web anda | Setiap lawatan ke laman web anda, dari mana-mana sahaja |
| **Menunjukkan lawatan daripada pembantu AI** | Tidak | Ya |
| **Memerlukan kod pada laman web anda** | Sekali sahaja, untuk membuktikan anda pemiliknya | Ya, tag Google pada setiap halaman |
| **Mula mengira** | Apabila anda menambah laman web anda kepadanya | Apabila tag itu dipasang |

Jika anda belum menyediakan Search Console, ikuti [panduan Search Console kami](/learn/google-search-console-setup) juga.

## Apa yang anda perlukan sebelum bermula

| Anda perlukan | Sebabnya |
|---|---|
| Akaun Google | Analytics terikat pada akaun Google. Jika boleh, gunakan akaun yang sama seperti untuk Search Console. |
| Laman web yang sudah diterbitkan | Tag pada laman web yang tersembunyi tiada lawatan untuk dikira. |
| Akses ke admin laman web anda | Untuk menampal “Measurement ID” (ID pengukuran) anda, atau memasang pemalam. |
| Alamat laman web anda, dengan tepat | Ia dimasukkan ke dalam strim data dalam langkah 2. |

## Langkah 1: Cipta akaun dan “property”

Dalam Analytics, “akaun” ialah perniagaan anda dan “property” ialah satu laman web.

::process-steps
---
items:
  - title: "Buka Google Analytics"
    body: "Pergi ke analytics.google.com dan log masuk. Pada kali pertama, tekan “Start measuring”. Jika anda sudah mempunyai akaun, buka “Admin”, tekan “Create” dan pilih “Property”."
  - title: "Namakan akaun itu"
    body: "Gunakan nama perniagaan anda. Biarkan kotak perkongsian data seperti sedia ada, atau buang tanda pada yang anda tidak mahu. Langkau bahagian ini jika anda sudah mempunyai akaun."
  - title: "Namakan “property” itu"
    body: "Gunakan nama laman web anda. Pilih zon waktu dan mata wang anda: laporan mengikut zon waktu yang anda pilih di sini."
  - title: "Terangkan perniagaan anda"
    body: "Pilih industri dan saiz perniagaan anda, kemudian tujuan anda menggunakan Analytics. Ini hanya mengubah laporan mana yang dipaparkan dahulu oleh Google."
  - title: "Tekan “Create”"
    body: "Terima terma Google. Google kemudian meminta anda menambah strim data, iaitu langkah 2."
---
::

## Langkah 2: Tambah laman web anda sebagai strim data web

Strim data ialah tempat datangnya lawatan. Bagi laman web, ia ialah strim web.

::process-steps
---
items:
  - title: "Pilih “Web”"
    body: "Google menawarkan “iOS app”, “Android app” dan “Web”. Pilih “Web”."
  - title: "Taip alamat laman web anda"
    body: "Taip alamat yang digunakan oleh pelawat anda, contohnya www.example.com, dan beri strim itu nama seperti “Laman web saya”."
  - title: "Biarkan “Enhanced measurement” kekal hidup"
    body: "Ia mengira paparan halaman, tatalan dan klik pada pautan luar untuk anda, tanpa apa-apa lagi yang perlu disediakan."
  - title: "Tekan “Create stream”"
    body: "Google memaparkan butiran strim itu. Salin “Measurement ID”: ia bermula dengan G-."
---
::

::callout{type="warning"}
Semak alamat dalam strim data itu supaya tiada kesilapan menaip. PostingExpress.ai meneliti semua “property” Analytics anda untuk mencari yang strim webnya mempunyai alamat laman web anda. Jika alamatnya berbeza, kami tidak dapat menemuinya.
::

Untuk mencari “Measurement ID” itu semula kemudian, buka **Admin**, kemudian **Data streams**, dan tekan strim anda.

## Langkah 3: Pasang tag Google pada laman web anda

Tag ialah sepotong kod kecil yang memberitahu Analytics tentang setiap lawatan. Cara menambahnya bergantung pada platform yang digunakan untuk membina laman web anda.

### Shopify

::process-steps
---
items:
  - title: "Pasang Google & YouTube"
    body: "Di Shopify App Store, cari Google & YouTube dan pasangkannya. Ia aplikasi percuma milik Google sendiri."
  - title: "Mulakan persediaan Analytics"
    body: "Buka aplikasi itu dari “Sales channels”. Di bahagian yang bertanya sama ada anda hanya mahu menyediakan Google Analytics 4, tekan “Get started”."
  - title: "Pilih “property” anda"
    body: "Log masuk dengan akaun Google daripada langkah 1, pilih “property” anda daripada senarai, tekan “Connect” dan kemudian “Confirm”."
---
::

Kedai anda mesti dibuka kepada umum: menurut Shopify, Analytics tidak dapat mengira lawatan selagi kedai itu berada dalam mod peribadi (“private mode”).

### Wix

Wix memerlukan pelan Premium dan domain anda sendiri yang telah disambungkan sebelum ia boleh menghantar lawatan ke Analytics.

::process-steps
---
items:
  - title: "Buka “Marketing Integrations”"
    body: "Dalam papan pemuka Wix anda, pergi ke “Settings” dan pilih “Marketing Integrations”."
  - title: "Sambungkan “Google Tag”"
    body: "Tekan “Connect” di bawah “Google Tag”, kemudian “Add Google Tag ID”."
  - title: "Tampal “Measurement ID” anda"
    body: "Tampal kod G- daripada langkah 2, tanpa ruang di hadapannya, dan tekan “Save”."
---
::

### WordPress

- **Cara pantas:** pasang pemalam percuma **Site Kit by Google** (“Plugins”, kemudian “Add New”, kemudian cari Site Kit). Semasa persediaannya, tandakan kotak untuk menyambungkan Google Analytics dan pilih “property” anda. Jika Site Kit sudah disediakan, buka **Site Kit**, kemudian **Settings**, kemudian **Connect More Services**.
- **Dengan pemalam lain:** banyak pemalam SEO dan analitik mempunyai kotak untuk “Measurement ID”. Tampal kod `G-` di situ dan simpan.

Gunakan satu cara sahaja. Dua tag pada laman web yang sama akan mengira setiap lawatan dua kali.

### Mana-mana laman web lain

Dalam Analytics, buka **Admin**, kemudian **Data streams**, tekan strim anda, kemudian **View tag instructions** dan **Install manually**. Salin keseluruhan kod itu dan tampal betul-betul selepas tag pembuka head pada setiap halaman laman web anda. Jika anda tidak boleh mengedit kod itu sendiri, hantar arahan tersebut kepada orang yang membina laman web anda.

## Langkah 4: Semak bahawa ia berfungsi

1. Buka laman web anda dalam tab lain atau pada telefon anda, dan layari dua atau tiga halaman.
2. Dalam Analytics, buka **Reports**, kemudian **Realtime**.
3. Dalam beberapa minit, anda sepatutnya melihat sekurang-kurangnya seorang pelawat: itulah anda.

Menurut Google, pengumpulan data boleh mengambil masa sehingga 30 minit untuk bermula selepas tag dipasang, jadi tunggu sebentar sebelum anda risau.

::callout{type="tip"}
Jika laman web anda memaparkan sepanduk kuki, pelawat yang tidak menerimanya biasanya tidak dikira. Analytics kemudiannya akan menunjukkan lawatan yang lebih sedikit daripada jumlah sebenar. Itu perkara biasa.
::

## Langkah 5: Sambungkan Analytics ke PostingExpress.ai

1. Dalam papan pemuka PostingExpress.ai anda, tekan **Sambungkan Analytics** dalam langkah-langkah persediaan, atau **Sambungkan** di halaman Integrasi.
2. Pilih akaun Google yang sama yang anda gunakan dalam langkah 1.
3. Pada skrin kebenaran Google, pastikan kotak Analytics kekal bertanda dan tekan **Continue**.

Ini log masuk Google yang sama seperti untuk Search Console, jadi jika kedua-dua kotak kekal bertanda, satu log masuk menyambungkan kedua-duanya. Kami hanya membaca angka anda. Kami tidak sekali-kali mengubah apa-apa dalam Analytics anda.

**Adakah “property” itu berada dalam akaun Google yang lain?** Buka Analytics dengan akaun yang memilikinya, pergi ke **Admin**, kemudian **Property access management**, tambah alamat e-mel akaun Google yang anda sambungkan ke PostingExpress.ai, dan berikannya peranan **Viewer**. Peranan “Viewer” sudah memadai, kerana kami hanya membaca.

## Apa yang boleh dijangka selepas itu

| Bila | Apa yang anda lihat |
|---|---|
| Dalam masa 30 minit | Lawatan anda sendiri dalam laporan “Realtime”. |
| Selepas 24 hingga 48 jam | Hari penuh yang pertama dalam laporan standard Analytics. |
| Dalam PostingExpress.ai | Halaman “Trafik & Pesaing” anda memaparkan 28 hari terakhir: setiap lawatan, dari mana datangnya, dan berapa banyak yang datang daripada pembantu AI. |
| Tidak sama sekali | Lawatan sebelum tag itu dipasang. |

## Jika berlaku masalah

| Masalah | Kemungkinan sebab | Apa yang perlu dibuat |
|---|---|---|
| “Realtime” tidak menunjukkan sesiapa | Tag itu tiada pada laman web yang sudah diterbitkan, atau anda menolak sepanduk kuki | Semak langkah 3 sekali lagi, terima kuki semasa lawatan anda sendiri, tunggu 30 minit |
| Setiap lawatan dikira dua kali | Tag itu ditambah di dua tempat | Kekalkan satu, buang yang satu lagi |
| PostingExpress.ai tidak dapat menemui “property” untuk laman web anda | Strim data itu mempunyai alamat yang berbeza, atau “property” itu berada dalam akaun Google lain | Betulkan alamat itu di bawah “Admin”, kemudian “Data streams”, atau tambah akaun anda sebagai “Viewer” |
| Angkanya jauh lebih rendah daripada jangkaan anda | Pelawat yang menolak kuki tidak dikira | Tidak perlu buat apa-apa: bandingkan bulan dengan bulan, bukan dengan alat lain |

## Senarai semak persediaan anda

::checklist
---
title: "Google Analytics 4, siap disediakan"
items:
  - "Saya mempunyai akaun Analytics dan satu “property” untuk laman web saya."
  - "Strim data web mempunyai alamat laman web saya yang tepat."
  - "Tag Google dipasang sekali sahaja, pada setiap halaman."
  - "Saya nampak lawatan saya sendiri dalam laporan “Realtime”."
  - "Analytics telah disambungkan ke PostingExpress.ai dengan akaun Google yang sama."
---
::

## Langkah seterusnya

Apabila kedua-dua alat disambungkan, papan pemuka anda menunjukkan apa yang orang cari dan apa yang mereka lakukan setelah tiba. Untuk mengikuti sekerap mana pembantu AI menyebut nama perniagaan anda, sesuatu yang tidak dapat dilihat oleh Analytics, baca [cara mengukur keterlihatan AI anda](/learn/measure-ai-visibility). Belum menggunakan PostingExpress.ai? Lihat rupa papan pemuka dan laporannya dalam [contoh laporan SEO dan GEO](/results).
