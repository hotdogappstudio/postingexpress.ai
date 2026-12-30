---
title: "Panduan markup schema: data terstruktur untuk Google dan AI"
description: "Apa itu markup schema (JSON-LD), tipe mana yang dipakai untuk usaha, produk, FAQ, atau artikel, contoh siap salin-tempel, dan cara mengujinya."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:5", "platform:4"]
takeaways:
  - "Markup schema adalah blok kode yang menyatakan fakta tentang sebuah halaman dalam kosakata bersama (schema.org), sehingga mesin tidak perlu menebak-nebak."
  - "JSON-LD adalah format yang direkomendasikan Google. Anda cukup menempelkannya ke halaman, dan tampilan halaman tidak berubah."
  - "Mulailah dengan Organization atau LocalBusiness, lalu Product, Article, dan BreadcrumbList. Beri markup hanya pada apa yang terlihat di halaman."
  - "Schema tidak menjamin rich results (hasil kaya) atau penyebutan oleh AI. Kini Google hanya menampilkan beberapa tipe, seperti FAQ dan HowTo, dalam kasus terbatas."
faq:
  - q: "Apakah saya perlu developer untuk menambahkan schema?"
    a: "Belum tentu. Anda bisa membuat kodenya dengan generator schema gratis kami, lalu menempelkannya ke halaman Anda atau ke kolom kode kustom di platform Anda. Plugin SEO di WordPress dan aplikasi di Shopify juga bisa menambahkannya."
  - q: "Apakah schema menaikkan peringkat?"
    a: "Google menyatakan bahwa data terstruktur bukan faktor peringkat langsung, tetapi membantu Google memahami halaman dan dapat membuat halaman Anda memenuhi syarat untuk rich results. Schema juga memberi sistem AI fakta yang lebih rapi untuk dibaca."
  - q: "Bolehkah saya menambahkan schema untuk hal yang tidak ada di halaman?"
    a: "Tidak. Pedoman Google mewajibkan markup sesuai dengan konten yang terlihat. Memberi markup pada informasi yang tersembunyi atau palsu dapat berujung pada tindakan manual."
  - q: "Tipe mana yang terbaik untuk usaha lokal?"
    a: "Gunakan LocalBusiness atau subtipe yang lebih spesifik seperti Restaurant, Dentist, atau Store, lengkap dengan alamat, telepon, jam buka, dan situs web Anda."
  - q: "Bagaimana cara menguji schema?"
    a: "Gunakan Rich Results Test dari Google untuk memeriksa kelayakan rich results, dan Schema Markup Validator di validator.schema.org untuk sintaks secara umum."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "what-is-seo"]
cta:
  text: "Belum yakin halaman mana saja yang belum punya schema? Jalankan pemeriksaan situs gratis."
  button: "Periksa situs saya gratis"
translatedFrom: "833ef0b54e9a8263"
---

**Markup schema**, disebut juga data terstruktur, adalah blok kode kecil yang menjelaskan fakta di sebuah halaman (siapa Anda, apa yang Anda jual, jam buka, harga, pertanyaan yang Anda jawab) dalam kosakata yang sama-sama dipahami mesin pencari dan sistem AI. Kosakata itu bernama schema.org, dan format yang direkomendasikan adalah **JSON-LD**.

Tanpa schema, mesin harus menyimpulkan sendiri dari teks Anda bahwa “Buka Senin sampai Jumat pukul 9 sampai 6” adalah jam buka. Dengan schema, Anda menyatakannya secara langsung.

## Mengapa ini penting untuk SEO dan GEO

| Manfaat | Bagaimana schema membantu |
|---|---|
| **Pemahaman** | Mesin pencari dan sistem AI membaca fakta Anda tanpa menebak-nebak |
| **Rich results** | Beberapa tipe membuat hasil Anda memenuhi syarat untuk tampilan yang lebih kaya, seperti harga dan rating produk |
| **Kejelasan entitas** | Menghubungkan halaman-halaman Anda dengan satu usaha atau orang, sehingga mendukung rekomendasi AI |
| **Konsistensi** | Satu sumber kebenaran yang jelas dan terstruktur untuk nama, alamat, telepon, dan URL |

Schema bukan sulap. Google menyatakan bahwa data terstruktur bukan faktor peringkat langsung, dan tidak ada markup yang menjamin rich results atau penyebutan oleh AI.

## Seperti apa bentuknya

Ini adalah JSON-LD untuk usaha lokal. Kode ini berada di dalam tag script di halaman dan tidak terlihat oleh pengunjung.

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

Anda bisa membuatnya tanpa menulis kode dengan [generator schema gratis](/tools/schema-generator).

## Tipe mana yang dipakai

| Halaman Anda | Tipe schema | Properti utama |
|---|---|---|
| Perusahaan secara keseluruhan | `Organization` | nama, url, logo, titik kontak, profil media sosial |
| Usaha lokal | `LocalBusiness` atau salah satu subtipenya | alamat, telepon, jam buka, kisaran harga |
| Halaman produk | `Product` + `Offer` | nama, gambar, merek, harga, mata uang, ketersediaan, ulasan |
| Tulisan blog atau panduan | `Article` (atau `BlogPosting`) | judul, penulis, datePublished, dateModified, gambar |
| Halaman berisi tanya jawab | `FAQPage` | pertanyaan dan jawaban yang diterima |
| Jejak navigasi | `BreadcrumbList` | posisi, nama, URL untuk setiap tingkat |
| Orang (penulis) | `Person` | nama, jabatan, tautan profil |
| Acara | `Event` | nama, tanggal mulai, lokasi, penawaran |
| Resep, kursus, video | `Recipe`, `Course`, `VideoObject` | detail khusus sesuai tipenya |

## Tiga cara menulis schema

| Format | Apa itu | Pendapat kami |
|---|---|---|
| **JSON-LD** | Blok script terpisah, tidak bercampur dengan tata letak halaman Anda | Direkomendasikan Google; paling mudah ditulis, diuji, dan dirawat |
| **Microdata** | Atribut yang ditambahkan di dalam tag HTML yang terlihat | Bisa dipakai, tetapi bercampur dengan desain halaman dan sulit dirawat |
| **RDFa** | Format lain yang juga berbasis atribut | Jarang menjadi pilihan tepat untuk situs kecil |

## Schema mana dulu? Urutan prioritas untuk usaha kecil

Mulailah dari yang teratas dan berhenti ketika tidak ada lagi halaman yang cocok. Skor ini adalah penilaian redaksi kami atas nilainya bagi situs usaha kecil pada umumnya.

::ranking-table
---
title: "Tipe schema yang layak ditambahkan lebih dulu (penilaian redaksi)"
scoreLabel: "Prioritas"
headers: ["Paling cocok untuk", "Upaya", "Manfaat utama"]
rows:
  - name: "LocalBusiness (atau subtipe yang spesifik)"
    score: 94
    cells: ["Toko, klinik, restoran, jasa", "Rendah", "Nama, alamat, telepon, dan jam buka yang jelas untuk pencarian dan AI"]
  - name: "Organization"
    score: 88
    cells: ["Semua usaha", "Rendah", "Satu identitas yang jelas: nama, logo, profil"]
  - name: "Product dengan Offer"
    score: 84
    cells: ["Toko online", "Sedang", "Harga, ketersediaan, dan rating yang bisa dibaca mesin"]
  - name: "BreadcrumbList"
    score: 70
    cells: ["Situs dengan beberapa tingkat halaman", "Rendah", "Jalur yang lebih rapi di hasil pencarian"]
  - name: "Article"
    score: 64
    cells: ["Blog dan panduan", "Rendah", "Penulis dan tanggal dinyatakan dengan jelas"]
  - name: "FAQPage"
    score: 58
    cells: ["Halaman dengan tanya jawab sungguhan", "Rendah", "Menjelaskan tanya jawab kepada mesin (rich results terbatas)"]
  - name: "Person (penulis)"
    score: 52
    cells: ["Konten yang digarap pakar", "Rendah", "Mendukung kepercayaan dan kejelasan entitas"]
note: "Manfaatnya bagi jawaban AI masuk akal, tetapi belum dikonfirmasi oleh penyedia mana pun. Nilainya bagi pencarian bergantung pada dukungan rich results Google saat ini."
---
::

## Contoh produk

Toko online bisa menjelaskan satu produk seperti ini. Setiap nilai harus sama dengan yang dilihat pengunjung di halaman.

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

## Apa yang perlu dicantumkan, menurut jenis halaman

| Jenis halaman | Selalu cantumkan | Cantumkan jika ada | Jangan cantumkan kecuali benar adanya |
|---|---|---|---|
| **Beranda** | Nama, url, dan logo Organization | Tautan profil media sosial, titik kontak | Penghargaan dan rating yang tidak bisa Anda tunjukkan |
| **Halaman kontak atau lokasi** | Nama, alamat, dan telepon LocalBusiness | Jam buka, kisaran harga, tautan peta | Area layanan yang sebenarnya tidak Anda jangkau |
| **Halaman produk** | Nama dan gambar Product, harga dan mata uang Offer | Merek, SKU, ketersediaan, ulasan | Rating ulasan yang tidak terlihat di halaman |
| **Panduan atau tulisan blog** | Judul, tanggal, dan penulis Article | Gambar, penerbit | Penulis yang tidak menulisnya |
| **Bagian FAQ** | Teks pertanyaan dan jawaban persis seperti yang ditampilkan | Tautan ke bagian halaman tersebut | Pertanyaan yang disembunyikan dari pengunjung |

## Apa yang masih ditampilkan Google

Google mengubah-ubah rich results mana yang ditampilkannya. Dua contoh yang umum:

| Tipe | Status (periksa dokumentasi Google terbaru) |
|---|---|
| Rich results FAQ | Sejak Agustus 2023, hanya ditampilkan untuk situs pemerintah dan kesehatan yang terkenal dan otoritatif |
| Rich results HowTo | Dihapus dari Pencarian Google pada September 2023 |
| Product, Review snippets, Breadcrumb, Article | Masih didukung dalam banyak kasus |

Meskipun rich results tidak ditampilkan, markup yang benar tetap menjelaskan konten Anda kepada mesin, dan FAQ serta langkah-langkah yang terlihat di halaman tetap berguna bagi pembaca dan bagi sistem AI yang membaca halaman itu.

## Tujuh aturan markup yang baik

::checklist
---
title: "Aturan schema"
items:
  - "Beri markup hanya pada apa yang bisa dilihat pengunjung di halaman itu."
  - "Gunakan tipe paling spesifik yang cocok (Dentist, bukan LocalBusiness)."
  - "Isi properti yang wajib dan yang direkomendasikan untuk tipe tersebut, dan lewati yang tidak Anda ketahui daripada menebak."
  - "Jaga agar nilainya sama persis dengan halaman dan dengan daftar usaha Anda di tempat lain (nama, alamat, telepon, harga)."
  - "Gunakan URL absolut dan tanggal berformat ISO (2026-12-08)."
  - "Perbarui setiap kali harga, jam buka, atau stok berubah."
  - "Validasi sebelum dan sesudah menerbitkan."
---
::

## Kesalahan umum

| Kesalahan | Mengapa menjadi masalah | Perbaikan |
|---|---|---|
| Memberi markup pada konten yang tidak ada di halaman | Melanggar pedoman; berisiko terkena tindakan manual | Jelaskan hanya konten yang terlihat |
| Rating ulasan palsu atau yang ditulis sendiri | Menyesatkan dan melanggar pedoman | Gunakan hanya ulasan asli yang terlihat |
| Harga atau jam buka yang tidak cocok | Membingungkan mesin dan pelanggan | Buat schema dari data yang sama dengan halaman |
| Blok ganda yang saling bertentangan | Plugin dan tema bisa sama-sama menambahkan schema | Pertahankan satu sumber per tipe; periksa kode sumber halaman |
| JSON tidak valid (kurang koma atau tanda kutip) | Seluruh blok diabaikan | Validasi dengan Schema Markup Validator |

## Cara menambahkannya

| Platform | Pilihan |
|---|---|
| Situs apa pun | Tempel blok script di bagian head atau body halaman, atau di kolom “custom code” (kode kustom) |
| WordPress | Plugin SEO seperti Yoast SEO atau Rank Math, atau plugin kode header dan footer |
| Shopify | Banyak tema sudah menyertakan schema produk; untuk yang lain, edit tema atau gunakan aplikasi |
| Wix | Gunakan opsi data terstruktur di alat SEO atau kode kustom, tergantung paket Anda |

## Cara menguji

::process-steps
---
title: "Uji dalam tiga langkah"
items:
  - title: "Rich Results Test"
    body: "Tempel URL halaman atau kode Anda ke Rich Results Test dari Google untuk melihat rich results mana yang bisa didapat halaman itu dan apakah ada kesalahan."
  - title: "Schema Markup Validator"
    body: "validator.schema.org memeriksa sintaks dan kosakata untuk semua tipe schema, bukan hanya yang dipakai Google."
  - title: "Search Console"
    body: "Setelah Google merayapi (crawl) halaman Anda, laporan Enhancements (Peningkatan) menunjukkan kesalahan dan peringatan di seluruh situs."
---
::

## Schema dan jawaban AI: apa yang kita ketahui dan yang belum

Markup schema sering digambarkan sebagai jalan pintas menuju jawaban AI. Gambaran yang jujur tidak sehebat itu, dan sebaiknya Anda memahaminya dengan jelas sebelum meluangkan waktu.

**Yang sudah pasti.** Data terstruktur membuat fakta di sebuah halaman tidak ambigu bagi mesin apa pun yang membacanya. Mesin pencari bisa memastikan bahwa sebuah angka adalah harga dan sebuah tanggal adalah waktu buka. Hal itu mengurangi kesalahan ketika informasi Anda ditampilkan di peta, rich results, dan panel pengetahuan, yang sering dijadikan rujukan oleh produk AI.

**Yang masuk akal tetapi belum terbukti.** Asisten AI pertama-tama membaca teks halaman, dan belum ada penyedia yang menyatakan secara resmi bahwa data terstruktur menaikkan peluang disebut dalam jawaban. Alasan untuk menambahkannya adalah fakta yang jelas dan konsisten lebih mudah diambil dan dicocokkan dengan sumber lain. Anggaplah ini sebagai satu masukan yang murah, bukan andalan yang bisa berdiri sendiri.

**Yang tidak benar.** Markup tidak membuat halaman yang lemah mendapat peringkat, tidak bisa menambahkan fakta yang tidak ada di halaman, dan rating karangan bisa berujung penalti. Jika halaman yang terlihat minim isi atau saling bertentangan, schema yang sempurna pun tidak akan menyelamatkannya.

Kesimpulan praktisnya: tulis dulu teks halaman yang jelas, lalu tambahkan schema untuk menegaskannya, sehingga keduanya menyatakan hal yang sama. Generator gratis kami membuat blok-blok yang paling umum, dan pemeriksaan situs kami menandai halaman yang belum memilikinya.

## Rutinitas lima langkah untuk situs kecil

1. **Buat daftar jenis halaman Anda.** Sebagian besar situs kecil memiliki beranda, halaman kontak atau lokasi, beberapa halaman layanan atau produk, dan beberapa panduan.
2. **Cocokkan setiap jenis halaman dengan satu tipe schema** memakai tabel di atas, dimulai dari baris dengan prioritas tertinggi.
3. **Buat kodenya** dengan [generator schema gratis](/tools/schema-generator), atau biarkan plugin SEO atau tema Anda yang membuatnya. Isi setiap kolom dari halaman itu sendiri agar nilainya cocok.
4. **Uji dengan dua cara.** Jalankan Rich Results Test untuk fitur Google dan Schema Markup Validator untuk sintaks secara umum. Perbaiki kesalahan lebih dulu, lalu peringatan yang relevan bagi Anda.
5. **Pasang pengingat di kalender.** Tinjau harga, jam buka, dan stok setiap kali berubah, dan lakukan pemeriksaan menyeluruh setiap tiga bulan.

## Langkah selanjutnya

Buat blok pertama Anda dengan [generator schema gratis](/tools/schema-generator), lalu baca [cara asisten AI memilih siapa yang direkomendasikan](/learn/how-ai-assistants-choose-who-to-recommend) untuk melihat di mana fakta terstruktur berperan. Belum tahu halaman mana yang belum punya schema? [Pemeriksaan situs web gratis](/free-check) melihat seluruh situs Anda dan memberi tahu Anda.
