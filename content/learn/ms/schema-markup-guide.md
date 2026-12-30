---
title: "Panduan penanda schema: data berstruktur untuk Google dan AI"
description: "Apa itu penanda schema (JSON-LD), jenis yang patut digunakan untuk perniagaan, produk, FAQ atau artikel, contoh salin dan tampal, serta cara mengujinya."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:5", "platform:4"]
takeaways:
  - "Penanda schema ialah satu blok kod yang menyatakan fakta tentang sesuatu halaman dalam kosa kata yang dikongsi bersama (schema.org) supaya mesin tidak perlu meneka."
  - "JSON-LD ialah format yang disyorkan Google. Anda hanya menampalnya ke dalam halaman, dan ia tidak mengubah rupa halaman itu."
  - "Mulakan dengan Organization atau LocalBusiness, kemudian Product, Article dan BreadcrumbList. Tandakan hanya apa yang kelihatan pada halaman."
  - "Schema tidak menjamin hasil kaya (rich results) atau sebutan oleh AI. Kini Google memaparkan sesetengah jenis, seperti FAQ dan HowTo, dalam kes yang terhad sahaja."
faq:
  - q: "Adakah saya memerlukan pembangun web untuk menambah schema?"
    a: "Tidak semestinya. Anda boleh menjana kodnya dengan penjana schema percuma kami dan menampalnya ke dalam halaman anda atau ke dalam ruangan kod tersuai platform anda. Pemalam SEO di WordPress dan aplikasi di Shopify juga boleh menambahkannya."
  - q: "Adakah schema menaikkan kedudukan?"
    a: "Google telah menyatakan bahawa data berstruktur bukan faktor kedudukan secara langsung, tetapi ia membantu Google memahami halaman dan boleh melayakkan anda untuk hasil kaya. Ia juga memberi sistem AI fakta yang lebih kemas untuk dibaca."
  - q: "Bolehkah saya menambah schema untuk perkara yang tiada pada halaman?"
    a: "Tidak. Garis panduan Google mewajibkan penanda sepadan dengan kandungan yang kelihatan. Menanda maklumat yang tersembunyi atau palsu boleh membawa kepada tindakan manual."
  - q: "Jenis manakah yang terbaik untuk perniagaan tempatan?"
    a: "Gunakan LocalBusiness atau subjenis yang lebih khusus seperti Restaurant, Dentist atau Store, dengan alamat, nombor telefon, waktu operasi dan laman web anda."
  - q: "Bagaimanakah cara menguji schema?"
    a: "Gunakan Rich Results Test daripada Google untuk menyemak kelayakan hasil kaya, dan Schema Markup Validator di validator.schema.org untuk sintaks umum."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "what-is-seo"]
cta:
  text: "Tidak pasti halaman mana yang belum ada schema? Jalankan semakan laman web percuma."
  button: "Semak laman web saya percuma"
translatedFrom: "833ef0b54e9a8263"
---

**Penanda schema**, juga dipanggil data berstruktur, ialah satu blok kod kecil yang menerangkan fakta pada sesuatu halaman (siapa anda, apa yang anda jual, waktu operasi anda, harga anda, soalan yang anda jawab) dalam kosa kata yang dikongsi oleh enjin carian dan sistem AI. Kosa kata itu dipanggil schema.org, dan format yang disyorkan ialah **JSON-LD**.

Tanpa schema, mesin terpaksa mengagak daripada teks anda bahawa “Buka Isn hingga Jum 9 hingga 6” ialah waktu operasi. Dengan schema, anda menyatakannya secara langsung.

## Mengapa ia penting untuk SEO dan GEO

| Manfaat | Cara schema membantu |
|---|---|
| **Pemahaman** | Enjin carian dan sistem AI membaca fakta anda tanpa meneka |
| **Hasil kaya** | Sesetengah jenis melayakkan hasil anda untuk paparan yang lebih menonjol, seperti harga dan penarafan produk |
| **Kejelasan entiti** | Menghubungkan halaman anda dengan satu perniagaan atau individu, lalu menyokong pengesyoran AI |
| **Konsistensi** | Satu sumber rujukan yang jelas dan berstruktur untuk nama, alamat, telefon dan URL |

Schema bukan sihir. Google telah menyatakan bahawa data berstruktur bukan faktor kedudukan secara langsung, dan tiada penanda yang menjamin hasil kaya atau sebutan oleh AI.

## Bagaimana rupanya

Ini JSON-LD untuk sebuah perniagaan tempatan. Ia terletak dalam tag script pada halaman dan tidak kelihatan kepada pelawat.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "CafeOrCoffeeShop",
  "name": "Blue Door Cafe",
  "url": "https://bluedoor.example",
  "telephone": "+852 1234 5678",
  "priceRange": "$$",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "12 Example Street",
    "addressLocality": "Mong Kok",
    "addressRegion": "Kowloon",
    "addressCountry": "HK"
  },
  "openingHours": ["Mo-Su 08:00-18:00"]
}
</script>
```

Anda boleh menghasilkannya tanpa menulis kod dengan [penjana schema percuma](/tools/schema-generator).

## Jenis mana yang patut digunakan

| Halaman anda | Jenis schema | Sifat utama |
|---|---|---|
| Seluruh syarikat | `Organization` | nama, URL, logo, titik hubungan, profil media sosial |
| Perniagaan tempatan | `LocalBusiness` atau subjenisnya | alamat, telefon, waktu operasi, julat harga |
| Halaman produk | `Product` + `Offer` | nama, imej, jenama, harga, mata wang, ketersediaan, ulasan |
| Catatan blog atau panduan | `Article` (atau `BlogPosting`) | tajuk, penulis, datePublished, dateModified, imej |
| Halaman soal jawab | `FAQPage` | soalan dan jawapan yang diterima |
| Jejak navigasi | `BreadcrumbList` | posisi, nama, URL bagi setiap aras |
| Individu (penulis) | `Person` | nama, jawatan, pautan profil |
| Acara | `Event` | nama, tarikh mula, lokasi, tawaran |
| Resipi, kursus, video | `Recipe`, `Course`, `VideoObject` | butiran khusus mengikut jenis |

## Tiga cara menulis schema

| Format | Apakah ia | Pandangan kami |
|---|---|---|
| **JSON-LD** | Blok skrip berasingan, terpisah daripada susun atur halaman anda | Disyorkan oleh Google; paling mudah ditulis, diuji dan diselenggara |
| **Microdata** | Atribut yang ditambah di dalam tag HTML anda yang kelihatan | Berfungsi, tetapi berselirat dengan reka bentuk halaman dan sukar diselenggara |
| **RDFa** | Satu lagi format berasaskan atribut | Jarang menjadi pilihan yang tepat untuk laman web kecil |

## Schema mana dahulu? Disusun mengikut keutamaan untuk perniagaan kecil

Mulakan dari atas dan berhenti apabila tiada lagi halaman yang sesuai. Skor ialah penilaian editorial kami tentang nilainya bagi laman web perniagaan kecil yang biasa.

::ranking-table
---
title: "Jenis schema yang patut ditambah dahulu (penilaian editorial)"
scoreLabel: "Keutamaan"
headers: ["Paling sesuai untuk", "Usaha", "Manfaat utama"]
rows:
  - name: "LocalBusiness (atau subjenis yang khusus)"
    score: 94
    cells: ["Kedai, klinik, restoran, perkhidmatan", "Rendah", "Nama, alamat, telefon dan waktu operasi yang jelas untuk carian dan AI"]
  - name: "Organization"
    score: 88
    cells: ["Setiap perniagaan", "Rendah", "Satu identiti yang jelas: nama, logo, profil"]
  - name: "Product dengan Offer"
    score: 84
    cells: ["Kedai dalam talian", "Sederhana", "Harga, ketersediaan dan penarafan yang boleh dibaca mesin"]
  - name: "BreadcrumbList"
    score: 70
    cells: ["Laman web dengan beberapa aras", "Rendah", "Laluan yang lebih kemas dipaparkan dalam hasil carian"]
  - name: "Article"
    score: 64
    cells: ["Blog dan panduan", "Rendah", "Penulis dan tarikh dinyatakan dengan jelas"]
  - name: "FAQPage"
    score: 58
    cells: ["Halaman dengan soal jawab sebenar", "Rendah", "Menerangkan soal jawab kepada mesin (hasil kaya terhad)"]
  - name: "Person (penulis)"
    score: 52
    cells: ["Kandungan yang diterajui pakar", "Rendah", "Menyokong kepercayaan dan kejelasan entiti"]
note: "Manfaat untuk jawapan AI memang munasabah tetapi belum disahkan oleh mana-mana penyedia. Nilainya untuk carian bergantung pada sokongan hasil kaya Google yang terkini."
---
::

## Contoh produk

Kedai dalam talian boleh menerangkan satu produk seperti ini. Setiap nilai mesti sepadan dengan apa yang pelawat lihat pada halaman.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Handmade ceramic mug, 350 ml",
  "image": "https://shop.example/images/mug.jpg",
  "brand": { "@type": "Brand", "name": "Example Studio" },
  "offers": {
    "@type": "Offer",
    "price": "180.00",
    "priceCurrency": "HKD",
    "availability": "https://schema.org/InStock",
    "url": "https://shop.example/products/ceramic-mug"
  }
}
</script>
```

## Apa yang perlu dimasukkan, mengikut jenis halaman

| Jenis halaman | Sentiasa masukkan | Masukkan jika ada | Jangan masukkan kecuali benar |
|---|---|---|---|
| **Halaman utama** | Nama, URL dan logo Organization | Pautan profil media sosial, titik hubungan | Anugerah dan penarafan yang tidak dapat anda tunjukkan |
| **Halaman hubungi atau lokasi** | Nama, alamat dan telefon LocalBusiness | Waktu operasi, julat harga, pautan peta | Kawasan perkhidmatan yang sebenarnya tidak anda liputi |
| **Halaman produk** | Nama dan imej Product, harga dan mata wang Offer | Jenama, SKU, ketersediaan, ulasan | Penarafan ulasan yang tidak kelihatan pada halaman |
| **Panduan atau catatan blog** | Tajuk, tarikh dan penulis Article | Imej, penerbit | Penulis yang tidak menulisnya |
| **Bahagian FAQ** | Teks soalan dan jawapan tepat seperti yang dipaparkan | Pautan ke bahagian halaman itu | Soalan yang disembunyikan daripada pelawat |

## Apa yang masih dipaparkan Google

Google mengubah hasil kaya mana yang dipaparkannya. Dua contoh yang biasa:

| Jenis | Status (semak dokumentasi Google yang terkini) |
|---|---|
| Hasil kaya FAQ | Sejak Ogos 2023, dipaparkan hanya untuk laman web kerajaan dan kesihatan yang terkenal dan berwibawa |
| Hasil kaya HowTo | Dikeluarkan daripada Carian Google pada September 2023 |
| Product, coretan ulasan (Review snippet), Breadcrumb, Article | Masih disokong dalam banyak kes |

Walaupun hasil kaya tidak dipaparkan, penanda yang betul tetap menerangkan kandungan anda kepada mesin, dan FAQ serta langkah-langkah yang kelihatan pada halaman kekal berguna kepada pembaca dan kepada sistem AI yang membaca halaman itu.

## Tujuh peraturan untuk penanda yang baik

::checklist
---
title: "Peraturan schema"
items:
  - "Tandakan hanya apa yang boleh dilihat pelawat pada halaman itu."
  - "Gunakan jenis paling khusus yang sesuai (Dentist dan bukannya LocalBusiness)."
  - "Isi sifat yang wajib dan yang disyorkan bagi jenis itu, dan lebih baik tinggalkan apa yang anda tidak tahu daripada meneka."
  - "Pastikan nilainya sama persis dengan halaman dan dengan penyenaraian anda yang lain (nama, alamat, telefon, harga)."
  - "Gunakan URL mutlak dan tarikh ISO (2026-12-08)."
  - "Kemas kini apabila harga, waktu operasi atau stok berubah."
  - "Sahkan sebelum dan selepas menerbitkan."
---
::

## Kesilapan biasa

| Kesilapan | Mengapa ia menjadi masalah | Pembaikan |
|---|---|---|
| Menanda kandungan yang tiada pada halaman | Melanggar garis panduan; berisiko dikenakan tindakan manual | Terangkan kandungan yang kelihatan sahaja |
| Penarafan ulasan palsu atau yang ditulis sendiri | Mengelirukan dan melanggar garis panduan | Gunakan ulasan sebenar yang kelihatan sahaja |
| Harga atau waktu operasi yang tidak sepadan | Mengelirukan mesin dan pelanggan | Jana schema daripada data yang sama dengan halaman |
| Blok berulang yang bercanggah | Pemalam dan tema boleh sama-sama menambah schema | Kekalkan satu sumber bagi setiap jenis; semak kod sumber halaman |
| JSON tidak sah (koma atau tanda petik tertinggal) | Seluruh blok diabaikan | Sahkan dengan Schema Markup Validator |

## Cara menambahnya

| Platform | Pilihan |
|---|---|
| Mana-mana laman web | Tampal blok skrip itu di bahagian head atau body halaman, atau dalam ruangan “custom code” (kod tersuai) |
| WordPress | Pemalam SEO seperti Yoast SEO atau Rank Math, atau pemalam kod header dan footer |
| Shopify | Banyak tema sudah menyertakan schema produk; untuk lebih daripada itu, edit tema atau gunakan aplikasi |
| Wix | Gunakan pilihan data berstruktur dalam alat SEO atau kod tersuai, bergantung pada pelan |

## Cara menguji

::process-steps
---
title: "Uji dalam tiga langkah"
items:
  - title: "Rich Results Test"
    body: "Tampal URL halaman atau kod anda ke dalam Rich Results Test daripada Google untuk melihat hasil kaya mana yang layak diperolehnya serta sebarang ralat."
  - title: "Schema Markup Validator"
    body: "validator.schema.org menyemak sintaks dan kosa kata bagi sebarang jenis schema, bukan hanya yang digunakan Google."
  - title: "Search Console"
    body: "Selepas Google merangkak (crawl) halaman anda, laporan Enhancements (Peningkatan) menunjukkan ralat dan amaran di seluruh laman web."
---
::

## Schema dan jawapan AI: apa yang kita tahu dan apa yang tidak

Penanda schema sering digambarkan sebagai jalan pintas untuk masuk ke dalam jawapan AI. Gambaran yang jujur lebih sederhana, dan elok anda jelas tentangnya sebelum melaburkan masa.

**Apa yang kukuh.** Data berstruktur menjadikan fakta pada sesuatu halaman tidak samar-samar bagi mana-mana mesin yang membacanya. Enjin carian boleh mengesahkan bahawa sesuatu nombor ialah harga dan sesuatu tarikh ialah waktu operasi. Ini mengurangkan kesilapan apabila maklumat anda dipaparkan dalam peta, hasil kaya dan panel pengetahuan, yang sering menjadi rujukan produk AI.

**Apa yang munasabah tetapi belum disahkan.** Pembantu AI membaca teks halaman dahulu, dan tiada penyedia yang pernah menyatakan secara rasmi bahawa data berstruktur meningkatkan peluang untuk disebut dalam jawapan. Alasan untuk menambahnya ialah fakta yang jelas dan konsisten lebih mudah diekstrak dan disemak silang dengan sumber lain. Anggaplah ia sebagai satu faktor penyumbang yang murah, bukan penentu dengan sendirinya.

**Apa yang tidak benar.** Penanda tidak menaikkan kedudukan halaman yang lemah, ia tidak boleh menambah fakta yang tiada pada halaman, dan penarafan rekaan boleh membawa kepada penalti. Jika halaman yang kelihatan itu nipis atau bercanggah, schema yang sempurna pun tidak akan menyelamatkannya.

Kesimpulan praktikalnya: tulis teks halaman yang jelas dahulu, kemudian tambah schema untuk mengesahkannya, supaya kedua-duanya menyatakan perkara yang sama. Penjana percuma kami membina blok yang paling lazim, dan semakan laman web kami menandakan halaman yang belum memilikinya.

## Rutin lima langkah untuk laman web kecil

1. **Senaraikan jenis halaman anda.** Kebanyakan laman web kecil mempunyai halaman utama, halaman hubungi atau lokasi, beberapa halaman perkhidmatan atau produk, dan beberapa panduan.
2. **Padankan setiap jenis dengan satu jenis schema** menggunakan jadual di atas, bermula dengan baris yang paling tinggi keutamaannya.
3. **Jana kodnya** dengan [penjana schema percuma](/tools/schema-generator), atau biarkan pemalam SEO atau tema anda menghasilkannya. Isi setiap ruangan berdasarkan halaman itu sendiri supaya nilainya sepadan.
4. **Uji dengan dua cara.** Jalankan Rich Results Test untuk ciri Google dan Schema Markup Validator untuk sintaks umum. Baiki ralat dahulu, kemudian amaran yang berkaitan dengan anda.
5. **Letakkan peringatan dalam kalendar.** Semak semula harga, waktu operasi dan stok setiap kali ia berubah, dan jalankan semakan penuh setiap suku tahun.

## Langkah seterusnya

Jana blok pertama anda dengan [penjana schema percuma](/tools/schema-generator), kemudian baca [cara pembantu AI memilih siapa yang disyorkan](/learn/how-ai-assistants-choose-who-to-recommend) untuk melihat di mana fakta berstruktur memainkan peranan. Tidak pasti halaman mana yang tiada schema? [Semakan laman web percuma](/free-check) melihat seluruh laman anda dan memberitahu anda.
