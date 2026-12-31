---
title: "Cara menyediakan Google Search Console, langkah demi langkah"
description: "Tambah laman web anda ke Google Search Console, sahkan pemilikan, hantar peta laman dan minta Google mengindeks halamannya, di Shopify, Wix atau WordPress."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Google Search Console ialah alat percuma Google yang menunjukkan carian mana yang membawa orang ke laman web anda. Menyediakannya mengambil masa kira-kira 15 minit."
  - "Ada empat langkah: tambah laman web anda, buktikan bahawa anda pemiliknya, hantar peta laman anda, dan minta Google mengindeks halaman anda yang paling penting."
  - "Di Shopify dan Wix, peta laman terletak di /sitemap.xml. Di WordPress, ia terletak di /wp-sitemap.xml, atau di /sitemap_index.xml jika ia dibuat oleh pemalam SEO."
  - "Lakukan ini sebelum anda menyambungkan Search Console ke PostingExpress.ai, dan log masuk dengan akaun Google yang sama, supaya kami dapat membaca angka sebenar anda daripada Google."
faq:
  - q: "Adakah Google Search Console percuma?"
    a: "Ya. Ia percuma untuk mana-mana laman web, dan anda hanya memerlukan akaun Google."
  - q: "Adakah saya memerlukan Search Console supaya laman web saya muncul di Google?"
    a: "Tidak. Google boleh menemui laman web tanpanya. Search Console membolehkan anda melihat apa yang ditemui Google, memberitahu Google tentang peta laman anda, dan meminta sesuatu halaman diindeks lebih cepat."
  - q: "Berapa lama sebelum saya nampak angka?"
    a: "Menurut Google, data mula muncul beberapa hari selepas anda menambah laman web. Laman web baharu yang belum ramai pelawat mungkin hanya menunjukkan sedikit sahaja pada mulanya."
  - q: "Patutkah saya memilih “property” jenis “Domain” atau “URL prefix”?"
    a: "Kedua-duanya berfungsi dengan PostingExpress.ai. “Property” jenis “URL prefix” lebih mudah disahkan di Shopify, Wix dan WordPress. “Property” jenis “Domain” meliputi setiap versi alamat anda, tetapi anda perlu menambah satu rekod di syarikat tempat anda membeli domain anda."
  - q: "Di manakah peta laman saya?"
    a: "Di Shopify dan Wix, tambah /sitemap.xml di hujung alamat laman web anda. Di WordPress, cuba /wp-sitemap.xml, atau /sitemap_index.xml jika anda menggunakan Yoast SEO atau Rank Math."
  - q: "Apakah yang PostingExpress.ai lakukan dengan Search Console saya?"
    a: "Ia hanya membaca angka anda: klik, kekerapan anda dipaparkan, serta carian dan halaman di sebalik angka itu. Ia tidak sekali-kali mengubah apa-apa dalam Search Console anda."
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "Tidak pasti apa yang Google nampak pada laman web anda hari ini? Tampal pautan anda dan dapatkan semakan percuma."
  button: "Semak laman web saya percuma"
translatedFrom: "3d81ed17df11b69b"
---

**Google Search Console** ialah alat percuma Google untuk pemilik laman web. Ia menunjukkan carian mana yang membawa orang ke laman web anda, sekerap mana halaman anda muncul di Google, dan sama ada Google menghadapi masalah membaca mana-mana halaman itu. Panduan ini membimbing anda dari kosong hingga semuanya siap berfungsi dalam empat langkah, kemudian menunjukkan cara menyambungkannya ke PostingExpress.ai.

Jika papan pemuka anda bertanya “sudahkah anda menyediakan Google Search Console?”, inilah halaman yang perlu anda ikuti. Kembali ke papan pemuka dan tekan “Sambungkan” apabila anda sampai ke langkah terakhir.

## Apa yang anda perlukan sebelum bermula

| Anda perlukan | Sebabnya |
|---|---|
| Akaun Google | Search Console terikat pada akaun Google. Akaun Gmail percuma sudah memadai. |
| Laman web yang sudah diterbitkan | Google tidak dapat mengesahkan laman web yang tersembunyi di sebalik kata laluan atau halaman “akan datang”. |
| Akses ke admin laman web anda | Untuk menampal satu baris kod pendek daripada Google, atau memasang pemalam. |
| Alamat laman web anda, dengan tepat | Dengan `https://` dan dengan atau tanpa `www`, sama seperti yang tertera di bar alamat pelayar. |

::callout{type="tip"}
Gunakan akaun Google yang akan kekal bersama perniagaan anda. Jika pereka atau agensi menyediakannya dengan akaun mereka sendiri, minta mereka menambah anda sebagai pemilik selepas itu.
::

## Langkah 1: Tambah laman web anda sebagai “property”

Search Console memanggil setiap laman web sebagai “property”.

::process-steps
---
items:
  - title: "Buka Search Console"
    body: "Pergi ke search.google.com/search-console dan log masuk dengan akaun Google anda."
  - title: "Tekan “Add property”"
    body: "Butang ini ada dalam senarai “property” di bahagian atas sebelah kiri. Kali pertama anda log masuk, Google terus memaparkan borangnya."
  - title: "Pilih jenis “property”"
    body: "Google menawarkan dua jenis: “Domain” dan “URL prefix”. Jadual di bawah membantu anda memilih."
  - title: "Taip alamat laman web anda"
    body: "Untuk “URL prefix”, taip alamat penuh berserta https://. Untuk “Domain”, taip namanya sahaja, contohnya example.com."
  - title: "Tekan “Continue”"
    body: "Google kini memaparkan cara-cara untuk membuktikan bahawa laman web itu milik anda. Itulah langkah 2."
---
::

| | URL prefix | Domain |
|---|---|---|
| **Apa yang anda taip** | `https://www.example.com` | `example.com` |
| **Apa yang diliputinya** | Hanya alamat yang bermula tepat seperti itu | Setiap versi: dengan dan tanpa `www`, `http` dan `https` |
| **Cara mengesahkan** | Beberapa cara, termasuk satu baris kod dalam laman web anda | Hanya melalui rekod di syarikat tempat anda membeli domain |
| **Paling sesuai untuk** | Pemilik Shopify, Wix dan WordPress yang mahukan cara pantas | Pemilik yang boleh mengubah tetapan domain mereka |

Kedua-dua jenis berfungsi dengan PostingExpress.ai. Jika anda tidak pasti, pilih “URL prefix” dan taip alamat itu tepat seperti yang dipaparkan oleh pelayar apabila anda membuka halaman utama anda.

## Langkah 2: Buktikan bahawa laman web itu milik anda

Google memerlukan bukti sebelum ia menunjukkan angka sesebuah laman web kepada anda. Cara memberikannya bergantung pada platform yang digunakan untuk membina laman web anda.

### Shopify

Kedai anda mesti dibuka kepada umum terlebih dahulu: Google tidak dapat mengesahkan kedai yang masih meminta kata laluan daripada pelawat.

::process-steps
---
items:
  - title: "Salin tag HTML"
    body: "Pada skrin pengesahan Google untuk “property” jenis “URL prefix”, buka “HTML tag” dan tekan “Copy”. Biarkan halaman ini terbuka."
  - title: "Buka kod tema anda"
    body: "Dalam admin Shopify anda, pergi ke “Online Store”. Di sebelah tema anda, buka menu dan pilih “Edit code”."
  - title: "Tampal tag itu"
    body: "Dalam folder “Layout”, buka theme.liquid. Tampal tag itu pada baris kosong betul-betul di bawah tag pembuka head, dan tekan “Save”."
  - title: "Tekan “Verify”"
    body: "Kembali ke Search Console dan tekan “Verify”. Jika Google memaparkan ralat, tunggu 15 minit dan tekan “Verify” sekali lagi."
---
::

### Wix

Wix memerlukan pelan Premium dan domain anda sendiri yang telah disambungkan sebelum sesebuah laman web boleh disahkan dengan Google.

- **Cara pantas:** dalam papan pemuka Wix anda, buka “SEO Setup Checklist”, selesaikan langkah pertamanya dan tekan **Connect to Google**. Wix menambah laman web anda ke Search Console dan menghantar peta laman untuk anda, jadi anda boleh melangkau langkah 3.
- **Secara manual:** pada skrin pengesahan Google untuk “property” jenis “URL prefix”, buka **HTML tag** dan salin tag itu. Dalam papan pemuka Wix anda, buka **SEO & GEO**, tatal ke **Tools and settings**, pilih **Site Verification**, buka **Google Search Console**, tampal tag itu dan tekan **Save**. Kembali ke Search Console dan tekan **Verify**.

### WordPress

- **Cara pantas:** pasang pemalam percuma **Site Kit by Google** (“Plugins”, kemudian “Add New”, kemudian cari Site Kit). Buka Site Kit, tekan **Sign in with Google** dan ikut langkah-langkahnya. Ia membuktikan bahawa laman web itu milik anda dan menambahkannya ke Search Console untuk anda.
- **Secara manual:** pada skrin pengesahan Google untuk “property” jenis “URL prefix”, buka **HTML tag** dan salin tag itu. Kebanyakan pemalam SEO, termasuk Yoast SEO dan Rank Math, mempunyai kotak untuk kod pengesahan Google dalam tetapannya. Tampal di situ, simpan, kemudian tekan **Verify** dalam Search Console.

### Mana-mana laman web lain

Jika anda boleh mengedit kod halaman utama anda, tambah “property” jenis “URL prefix” dan buka “HTML tag”: tampal tag itu di dalam bahagian head halaman utama, terbitkan, dan tekan “Verify”.

Jika tidak boleh, pilih “property” jenis “Domain”. Google memberi anda sepotong teks pendek yang dipanggil rekod TXT. Log masuk ke syarikat tempat anda membeli domain, tambah rekod itu pada tetapan DNS domain tersebut, dan tekan “Verify”. Menurut Google, rekod baharu boleh mengambil masa sehingga dua atau tiga hari untuk dikesan, jadi cuba lagi pada keesokan harinya jika gagal.

::callout{type="warning"}
Biarkan tag atau rekod itu di tempatnya selepas anda disahkan. Google menyemaknya semula dari semasa ke semasa, dan anda akan kehilangan akses jika ia tiada.
::

## Langkah 3: Hantar peta laman anda

Peta laman ialah fail yang menyenaraikan halaman-halaman laman web anda. Menghantarnya bermaksud memberitahu Google di mana fail itu berada. Anda tidak perlu memuat naik apa-apa.

### Cari alamat peta laman anda

| Laman web anda dibina dengan | Peta laman biasanya terletak di |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress, tanpa pemalam SEO | `/wp-sitemap.xml` |
| WordPress, dengan Yoast SEO atau Rank Math | `/sitemap_index.xml` |
| Lain-lain | Cuba `/sitemap.xml` dahulu |

Tambah akhiran itu pada alamat laman web anda dan buka dalam pelayar, contohnya `https://www.example.com/sitemap.xml`. Jika anda melihat senarai pautan, itulah peta laman anda.

Masih tidak pasti? Semak laman web anda dengan [penyemak robots.txt untuk perangkak AI](/tools/robots-checker) percuma kami. Jika laman web anda menyatakan peta lamannya, hasilnya memaparkan alamat itu di bawah “Peta laman yang disenaraikan”.

### Hantar peta laman itu

::process-steps
---
items:
  - title: "Buka “Sitemaps”"
    body: "Dalam Search Console, pilih “Sitemaps” dalam menu di sebelah kiri, di bawah “Indexing”."
  - title: "Taip alamat peta laman"
    body: "Dalam kotak bernama “Add a new sitemap”, taip akhiran yang anda temui tadi, contohnya sitemap.xml. Google mengisi bahagian awal alamat itu untuk anda."
  - title: "Tekan “Submit”"
    body: "Peta laman itu muncul dalam senarai di bawah. Statusnya bertukar kepada “Success” sebaik sahaja Google selesai membacanya, dan ini boleh mengambil masa beberapa hari."
---
::

Anda hanya perlu melakukannya sekali. Shopify, Wix dan WordPress mengemas kini peta laman itu dengan sendirinya apabila anda menambah halaman, produk atau hantaran blog.

## Langkah 4: Minta Google mengindeks halaman penting anda

Peta laman memberitahu Google apa yang ada. Alat “URL Inspection” pula membolehkan anda menyemak satu halaman dan meminta Google melawatnya segera. Gunakannya untuk halaman utama anda dan beberapa halaman yang paling penting, bukan untuk setiap halaman.

::process-steps
---
items:
  - title: "Tampal alamat halaman"
    body: "Tampal alamat penuh halaman itu ke dalam bar carian di bahagian atas Search Console dan tekan Enter."
  - title: "Baca hasilnya"
    body: "Google menjawab dengan “URL is on Google” (URL ada di Google), atau “URL is not on Google” (URL tiada di Google) berserta sebabnya."
  - title: "Tekan “Request indexing”"
    body: "Google memasukkan halaman itu ke dalam baris gilirnya. Menurut Google, pengindeksan boleh mengambil masa sehingga satu atau dua minggu, dan permintaan bukanlah janji bahawa halaman itu akan muncul."
---
::

Ulangi langkah yang sama setiap kali anda menerbitkan halaman baharu yang penting atau membuat banyak perubahan pada sesuatu halaman.

## Langkah 5: Sambungkan Search Console ke PostingExpress.ai

Kini papan pemuka anda ada sesuatu untuk dibaca.

1. Dalam papan pemuka PostingExpress.ai anda, tekan **Sambungkan Search Console** dalam langkah-langkah persediaan, atau **Sambungkan** di halaman Integrasi.
2. Pilih akaun Google yang sama yang anda gunakan dalam langkah 1.
3. Pada skrin kebenaran Google, pastikan kotak Search Console kekal bertanda dan tekan **Continue**.

Kami hanya membaca angka anda. Kami tidak sekali-kali mengubah apa-apa dalam Search Console anda. Jika anda ingin tahu maklumat apa yang kami kumpulkan daripada anda, [klik di sini](/privacy).

**Adakah “property” itu berada dalam akaun Google yang lain?** Buka Search Console dengan akaun yang memilikinya, pergi ke **Settings**, kemudian **Users and permissions**, tekan **Add user** dan taip alamat e-mel akaun Google yang anda sambungkan ke PostingExpress.ai. Kebenaran “Restricted” sudah memadai, kerana kami hanya membaca.

## Apa yang boleh dijangka selepas itu

| Bila | Apa yang anda lihat |
|---|---|
| Pada hari yang sama | “Property” itu sudah wujud dan disahkan. Laporan masih kosong. |
| Selepas beberapa hari | Klik dan teraan pertama muncul dalam laporan “Performance” (Prestasi) di Search Console. |
| Setiap hari selepas itu | Angka Search Console biasanya lewat kira-kira 2 hari, jadi lawatan hari ini akan muncul lusa. |
| Dalam PostingExpress.ai | Halaman “Laman utama” dan halaman “Trafik & Pesaing” anda memaparkan 28 hari terakhir: klik, teraan, carian teratas dan halaman teratas. |

## Jika berlaku masalah

| Masalah | Kemungkinan sebab | Apa yang perlu dibuat |
|---|---|---|
| Pengesahan gagal | Tag itu belum ada pada halaman utama yang sudah diterbitkan, atau laman web itu tersembunyi di sebalik kata laluan | Terbitkan laman web itu, tunggu 15 minit, tekan “Verify” sekali lagi |
| Peta laman menunjukkan “Couldn't fetch” (tidak dapat diambil) | Alamatnya salah, atau laman web itu menyekat Google | Buka alamat peta laman itu dalam pelayar anda. Jika ia terbuka, tunggu beberapa hari: Google akan mencuba lagi dengan sendirinya |
| Halaman “Sitemaps” tidak membenarkan anda menghantar | Anda hanya pengguna “property” itu, bukan pemilik | Minta pemilik menghantarnya, atau menjadikan anda pemilik |
| PostingExpress.ai mengatakan laman web anda tiada dalam Search Console | Anda menyambungkan akaun Google yang berbeza daripada akaun yang memiliki “property” itu | Sambungkan semula dengan akaun yang betul, atau tambah akaun anda di bawah “Users and permissions” |
| Semuanya sudah disediakan tetapi angkanya sifar | Laman web itu masih baharu, atau Google belum memaparkannya dalam mana-mana carian | Beri masa beberapa minggu, dan teruskan menerbitkan halaman yang berguna |

## Senarai semak persediaan anda

::checklist
---
title: "Google Search Console, siap disediakan"
items:
  - "Laman web saya telah ditambah sebagai “property” dan dipaparkan sebagai disahkan."
  - "Tag atau rekod pengesahan masih berada di tempatnya."
  - "Peta laman saya telah dihantar dan statusnya “Success”."
  - "Saya telah meminta Google mengindeks halaman utama saya dan halaman-halaman saya yang paling penting."
  - "Search Console telah disambungkan ke PostingExpress.ai dengan akaun Google yang sama."
---
::

## Langkah seterusnya

Search Console menunjukkan lawatan yang datang daripada Google. Untuk melihat setiap lawatan, termasuk yang dihantar oleh pembantu AI kepada anda, [sediakan Google Analytics 4](/learn/google-analytics-4-setup) juga. Untuk memahami maksud angka-angka itu, baca [Apakah itu SEO?](/learn/what-is-seo). Belum menggunakan PostingExpress.ai? [Semakan laman web percuma](/free-check) menunjukkan bagaimana Google dan pembantu AI melihat laman web anda hari ini.
