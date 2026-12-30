---
title: "Perayap AI dan robots.txt: bot mana diizinkan atau diblokir"
description: "Tabel referensi GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, dan lainnya, fungsi masing-masing, serta aturan robots.txt siap salin."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "Perusahaan AI menjalankan perayap yang berbeda untuk tugas yang berbeda: mencari sumber untuk dikutip dalam jawaban, mengambil halaman atas permintaan pengguna, dan mengumpulkan data untuk melatih model. Anda bisa mengizinkan atau memblokir masing-masing secara terpisah."
  - "Jika ingin direkomendasikan, jangan blokir perayap jawaban dan pencarian (misalnya OAI-SearchBot, Claude-SearchBot, PerplexityBot) maupun perayap mesin pencari biasa (Googlebot, Bingbot)."
  - "Memblokir perayap pelatihan seperti GPTBot, ClaudeBot, atau Google-Extended adalah keputusan terpisah dan tidak dengan sendirinya menghapus Anda dari jawaban AI atau dari Google Search."
  - "robots.txt adalah permintaan, bukan gembok. Periksa hasilnya dengan alat pemeriksa gratis, dan periksa juga firewall atau CDN Anda."
faq:
  - q: "Jika saya memblokir GPTBot, apakah ChatGPT akan berhenti merekomendasikan saya?"
    a: "OpenAI menyatakan bahwa pengaturan tiap perayapnya berdiri sendiri. GPTBot berkaitan dengan data pelatihan, sedangkan OAI-SearchBot dipakai untuk memunculkan situs di pencarian ChatGPT. Memblokir GPTBot saja semestinya tidak menghapus Anda dari jawaban pencarian, tetapi pastikan di dokumentasi OpenAI yang terbaru."
  - q: "Apakah memblokir Google-Extended merugikan peringkat saya di Google?"
    a: "Tidak. Google menjelaskan Google-Extended sebagai pengaturan yang menentukan apakah konten dipakai untuk Gemini dan penggunaan AI tertentu. Google Search dan AI Overviews mengandalkan Googlebot."
  - q: "Apakah semua perayap mematuhi robots.txt?"
    a: "Perayap yang bereputasi baik mematuhinya, tetapi kepatuhan itu bersifat sukarela. Bot pengambil yang dipicu pengguna (ketika seseorang meminta asisten membuka sebuah halaman) mungkin diperlakukan berbeda oleh sebagian operator. Gunakan aturan firewall atau server jika Anda perlu pemblokiran yang pasti berlaku."
  - q: "Di mana robots.txt diletakkan?"
    a: "Di root domain Anda: https://yourdomain.com/robots.txt. Setiap subdomain memerlukan file sendiri."
  - q: "Bagaimana cara mengujinya?"
    a: "Gunakan alat gratis kami, pemeriksa robots.txt untuk bot AI, yang membaca file Anda dengan aturan robots.txt standar dan menampilkan status setiap bot."
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "Tidak yakin apa saja yang diizinkan robots.txt Anda? Periksa dalam beberapa detik dengan pemeriksa bot AI gratis."
  button: "Buka pemeriksa gratis"
  to: "/tools/robots-checker"
translatedFrom: "5f1c354260ff169d"
---

**robots.txt** adalah file teks biasa di root situs web Anda yang memberi tahu perayap bagian mana dari situs yang boleh mereka ambil. Untuk visibilitas AI, file ini penting dengan cara yang baru: sebagian perayap AI mencari sumber untuk dikutip dalam jawaban, dan jika Anda memblokirnya, kemungkinan Anda disebut jauh lebih kecil.

::callout{type="tip" title="Periksa dulu file Anda"}
Gunakan alat gratis [pemeriksa robots.txt untuk bot AI](/tools/robots-checker) untuk melihat bot mana dalam daftar di bawah yang bisa menjangkau beranda Anda saat ini.
::

## Tiga tugas yang dijalankan perayap AI

| Tugas | Apa yang terjadi | Akibatnya jika diblokir |
|---|---|---|
| **Pencarian dan jawaban** | Perayap mengindeks halaman agar asisten bisa menemukan dan mengutipnya | Kemungkinan Anda dikutip dalam jawaban asisten tersebut jauh lebih kecil |
| **Pengambilan atas permintaan pengguna** | Seseorang meminta asisten membuka sebuah halaman, lalu bot pengambil mengunjunginya | Asisten mungkin tidak bisa membaca halaman Anda saat diminta |
| **Pelatihan** | Konten dikumpulkan untuk membangun atau menyempurnakan model | Konten Anda tidak dipakai untuk pelatihan (oleh perayap yang mematuhi aturan itu) |

## Tabel referensi perayap AI dan perayap pencarian

Nama dan perilaku di bawah ini sesuai dengan dokumentasi tiap operator pada saat panduan ini ditulis. Pastikan lagi di halaman operator sebelum mengandalkannya, karena bisa berubah.

| Token user-agent | Operator | Tugas | Jika tujuan Anda adalah direkomendasikan |
|---|---|---|---|
| `Googlebot` | Google | Perayapan (crawl) untuk pencarian, juga sumber untuk AI Overviews | Izinkan |
| `Bingbot` | Microsoft | Pencarian Bing, yang memasok data ke Copilot | Izinkan |
| `OAI-SearchBot` | OpenAI | Memunculkan situs di pencarian ChatGPT | Izinkan |
| `ChatGPT-User` | OpenAI | Mengambil halaman saat pengguna ChatGPT memintanya | Izinkan |
| `GPTBot` | OpenAI | Mengumpulkan data pelatihan | Terserah Anda |
| `Claude-SearchBot` | Anthropic | Meningkatkan hasil pencarian Claude | Izinkan |
| `Claude-User` | Anthropic | Mengambil halaman saat pengguna Claude memintanya | Izinkan |
| `ClaudeBot` | Anthropic | Mengumpulkan data pelatihan | Terserah Anda |
| `PerplexityBot` | Perplexity | Mengindeks halaman yang bisa dikutip Perplexity | Izinkan |
| `Perplexity-User` | Perplexity | Mengambil halaman saat pengguna memintanya | Izinkan |
| `Google-Extended` | Google | Token kontrol: penggunaan konten untuk Gemini dan penggunaan AI tertentu | Terserah Anda (tidak memengaruhi Search) |
| `Applebot-Extended` | Apple | Token kontrol: penggunaan konten untuk model AI Apple | Terserah Anda |
| `CCBot` | Common Crawl | Kumpulan data web publik yang banyak dipakai untuk pelatihan model | Terserah Anda |
| `Meta-ExternalAgent` | Meta | Mengumpulkan konten untuk model AI milik Meta | Terserah Anda |
| `Bytespider` | ByteDance | Mengumpulkan konten untuk produk AI ByteDance | Terserah Anda |
| `Amazonbot` | Amazon | Alexa dan jawaban AI Amazon | Izinkan jika relevan |

## Aturan siap salin-tempel untuk tiga tujuan umum

### Tujuan 1: terlihat di mana-mana (dan mengizinkan pelatihan)

Ini juga yang Anda dapatkan jika sama sekali tidak punya robots.txt. Tetap blokir area pribadi.

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### Tujuan 2: dikutip dalam jawaban AI, tetapi menolak pelatihan model

```text
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

Perayap pencarian dan jawaban (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot, dan lainnya) tidak disebutkan, jadi mereka mengikuti aturan `*` dan bisa membaca halaman publik Anda.

### Tujuan 3: memblokir semua perayap AI

Pilih ini hanya jika Anda tidak ingin produk AI mana pun memakai atau mengutip konten Anda, dan menerima bahwa Anda kemungkinan besar tidak akan direkomendasikan.

```text
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: CCBot
Disallow: /
```

## Pilihan mana yang cocok untuk bisnis Anda?

| Jenis bisnis | Pilihan umum | Alasan |
|---|---|---|
| Bisnis lokal, toko, restoran, klinik | Tujuan 1 atau 2 | Anda ingin ditemukan dan direkomendasikan |
| Toko online | Tujuan 1 atau 2 | Fakta produk dalam jawaban AI bisa mendatangkan pembeli |
| Penerbit dengan konten berbayar | Tujuan 2 atau 3 | Melindungi nilai konten; timbang kerugiannya dari sisi visibilitas |
| Situs pribadi atau khusus anggota | Tujuan 3 ditambah login | Menjaga konten agar tidak masuk indeks publik |

## Angka-angka di balik robots.txt

Google mendokumentasikan batas pasti untuk cara mereka membaca file ini. Perayap lain bisa berbeda, tetapi angka-angka ini adalah patokan yang aman.

::stat-row
---
items:
  - value: "500 KiB"
    label: "Ukuran maksimum robots.txt yang dibaca Google. Aturan setelah batas itu diabaikan."
    source: "Google Search Central, spesifikasi robots.txt"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24 jam"
    label: "Lama waktu Google umumnya menyimpan robots.txt Anda di cache, sehingga perubahan bisa butuh hingga satu hari untuk terbaca."
    source: "Google Search Central, spesifikasi robots.txt"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50.000 URL"
    label: "Maksimum per file peta situs (sitemap), atau 50 MB tanpa kompresi. Situs yang lebih besar memakai beberapa peta situs."
    source: "Google Search Central, membuat peta situs"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## Apa yang terjadi jika robots.txt tidak ada atau rusak

Cara file ini disajikan sama pentingnya dengan isinya. Beginilah Google memperlakukan setiap respons; perayap lain berbeda-beda, jadi ujilah perayap yang penting bagi Anda.

| Apa yang dikembalikan server Anda untuk /robots.txt | Apa yang dilakukan Google | Risiko bagi Anda |
|---|---|---|
| **200 dengan aturan** | Mengikuti aturannya | Tidak ada jika aturannya benar |
| **404 atau 4xx lainnya (bukan 429)** | Menganggap file tidak ada: tanpa pembatasan | Semuanya bisa dirayapi, termasuk area pribadi |
| **Redirect** (hingga lima lompatan) | Mengikutinya; setelah itu, dianggap sebagai 404 | Redirect yang berputar-putar diam-diam menghapus aturan Anda |
| **5xx atau 429** | Menghentikan perayapan sementara hingga 12 jam, lalu memakai salinan terakhir yang baik hingga 30 hari | Server yang rusak bisa membuat perayapan seluruh situs tersendat |
| **Timeout atau error DNS** | Umumnya berhenti merayapi sampai diperbaiki | Perayapan dan kutipan AI sama-sama berhenti |

## Di mana mengubahnya di platform yang umum

Menu bisa berubah, jadi carilah nama terbarunya di halaman bantuan platform Anda.

| Platform | Tempat robots.txt biasanya berada | Jebakan umum |
|---|---|---|
| **WordPress** | File virtual yang diedit lewat plugin SEO Anda, atau file sungguhan di root situs | Pengaturan keamanan atau privasi yang meminta perayap menjauh dari seluruh situs |
| **Shopify** | File yang dibuat otomatis dan bisa Anda sesuaikan dengan templat | Mengira file ini tidak bisa diedit, atau merusak aturan bawaan saat mengeditnya |
| **Wix** | Bisa diedit di area alat SEO pada dasbor Anda | Membiarkan pengaturan staging atau “hide from search” (sembunyikan dari pencarian) tetap aktif |
| **Squarespace** | Dibuat otomatis, dengan pengeditan terbatas | Tidak sengaja memakai tombol visibilitas pencarian untuk seluruh situs |
| **Situs atau hosting kustom** | File teks di root situs | Mengunggahnya ke subfolder, tempat yang tidak akan diperiksa perayap |
| **Cloudflare atau CDN lain** | Bukan di robots.txt: di pengaturan bot atau perayap AI | Pemblokiran bot AI sekali klik yang mengalahkan apa yang diizinkan robots.txt |

## Kesalahan menurut besarnya kerugian

Peringkat redaksi kami tentang seberapa merugikan tiap kesalahan bagi bisnis yang ingin ditemukan.

::ranking-table
---
title: "Kesalahan robots.txt dan perayap (penilaian redaksi)"
scoreLabel: "Kerugian"
headers: ["Seberapa sering", "Seberapa mudah dikenali"]
rows:
  - name: "Disallow: / untuk seluruh situs yang tertinggal dari masa pengembangan atau staging"
    score: 98
    cells: ["Sering", "Mudah dengan alat pemeriksa"]
  - name: "CDN atau firewall memblokir bot AI dan bot tak dikenal"
    score: 90
    cells: ["Sering", "Sulit: tidak terlihat di robots.txt"]
  - name: "Memblokir perayap pencarian (OAI-SearchBot, PerplexityBot) padahal bermaksud memblokir pelatihan"
    score: 84
    cells: ["Sering", "Mudah dengan alat pemeriksa"]
  - name: "Error server atau redirect yang berputar-putar pada /robots.txt"
    score: 78
    cells: ["Kadang-kadang", "Sedang"]
  - name: "Aturan ditulis di file subdomain yang salah"
    score: 62
    cells: ["Kadang-kadang", "Sedang"]
  - name: "File melebihi 500 KiB, sehingga aturan di bagian akhir diabaikan"
    score: 40
    cells: ["Jarang", "Sedang"]
---
::

## Aturan yang sering menjebak

1. **Satu grup per user-agent.** Bot mengikuti grup paling spesifik yang menyebut namanya. Jika `GPTBot` punya grup sendiri, aturan `*` tidak lagi berlaku untuknya.
2. **Urutan aturan tidak menentukan.** Aturan yang cocok dan paling panjang yang menang, dan `Allow` menang jika seri.
3. **`Disallow:` yang kosong mengizinkan semuanya.** `Disallow: /` memblokir semuanya.
4. **Setiap subdomain memerlukan file sendiri.** `shop.yourdomain.com/robots.txt` adalah file terpisah.
5. **Jangan mengandalkan robots.txt untuk keamanan.** Halaman yang diblokir robots.txt tetap bisa ditautkan dan dilihat orang.
6. **robots.txt memblokir perayapan, bukan pengindeksan.** Agar sebuah halaman tidak muncul di hasil pencarian, gunakan aturan `noindex` pada halaman yang bisa dijangkau perayap.

## Tempat lain bot diblokir: firewall atau CDN Anda

Banyak situs memblokir bot AI tanpa aturan robots.txt. Plugin keamanan, firewall aplikasi web, dan CDN bisa meminta verifikasi dari bot tak dikenal atau menolaknya, dan sebagian CDN menawarkan pemblokiran bot AI sekali klik yang mungkin aktif secara default untuk situs baru. Jika alat pemeriksa menyatakan “Diizinkan” tetapi asisten tetap tidak bisa membaca halaman Anda, periksa:

- Pengaturan bot atau perayap AI di CDN atau firewall Anda.
- Plugin keamanan WordPress yang memiliki perlindungan bot.
- Pembatasan jumlah permintaan atau pemblokiran negara di tingkat hosting.

## Memastikan semuanya berhasil

::process-steps
---
title: "Pemeriksaan empat langkah"
items:
  - title: "Buka robots.txt Anda"
    body: "Kunjungi https://yourdomain.com/robots.txt di browser dan baca isinya. Jika yang muncul adalah halaman HTML, berarti file itu tidak ada."
  - title: "Jalankan alat pemeriksa"
    body: "Gunakan pemeriksa bot AI gratis untuk melihat status setiap bot untuk beranda Anda."
  - title: "Periksa log server Anda"
    body: "Cari nama-nama perayap di log Anda untuk memastikan mereka berkunjung dan mendapat respons normal."
  - title: "Uji sebuah asisten"
    body: "Minta asisten yang punya fitur pencarian meringkas sebuah halaman di situs Anda, lalu lihat apakah ia bisa membacanya."
---
::

## Langkah selanjutnya

Baca [penjelasan llms.txt](/learn/llms-txt-explained) untuk mengenal file lain yang sering ditanyakan orang, dan [cara asisten AI memilih siapa yang direkomendasikan](/learn/how-ai-assistants-choose-who-to-recommend) untuk gambaran yang lebih besar. Pemeriksa itu hanya membaca satu file. [Pemeriksaan situs web gratis](/free-check) juga menunjukkan perayap AI mana yang bisa membaca situs Anda, beserta masalah teknis lainnya.
