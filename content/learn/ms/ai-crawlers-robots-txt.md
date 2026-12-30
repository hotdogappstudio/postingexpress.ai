---
title: "Perangkak AI dan robots.txt: benarkan atau sekat bot mana?"
description: "Jadual rujukan GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended dan lain-lain: fungsi setiap bot serta peraturan robots.txt sedia disalin."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "Syarikat AI menggunakan perangkak yang berbeza untuk kerja yang berbeza: mencari sumber untuk dipetik dalam jawapan, mengambil halaman atas permintaan pengguna, dan mengumpul data untuk melatih model. Anda boleh membenarkan atau menyekat setiap satu secara berasingan."
  - "Jika anda mahu disyorkan, jangan sekat perangkak jawapan dan carian (contohnya OAI-SearchBot, Claude-SearchBot, PerplexityBot) atau perangkak carian biasa (Googlebot, Bingbot)."
  - "Menyekat perangkak latihan seperti GPTBot, ClaudeBot atau Google-Extended ialah keputusan yang berasingan dan tidak dengan sendirinya mengeluarkan anda daripada jawapan AI atau Carian Google."
  - "robots.txt ialah permintaan, bukan kunci. Semak hasilnya dengan penyemak percuma, dan semak juga tembok api atau CDN anda."
faq:
  - q: "Jika saya menyekat GPTBot, adakah ChatGPT akan berhenti mengesyorkan saya?"
    a: "OpenAI menyatakan bahawa tetapan perangkaknya tidak bergantung antara satu sama lain. GPTBot berkaitan dengan data latihan, manakala OAI-SearchBot digunakan untuk memaparkan laman web dalam carian ChatGPT. Menyekat GPTBot sahaja sepatutnya tidak mengeluarkan anda daripada jawapan carian, tetapi sahkan dalam dokumentasi semasa OpenAI."
  - q: "Adakah menyekat Google-Extended menjejaskan kedudukan saya di Google?"
    a: "Tidak. Google menerangkan Google-Extended sebagai kawalan yang menentukan sama ada kandungan digunakan untuk Gemini dan kegunaan AI tertentu. Carian Google dan AI Overviews bergantung pada Googlebot."
  - q: "Adakah semua perangkak mematuhi robots.txt?"
    a: "Perangkak yang bereputasi baik mematuhinya, tetapi pematuhan itu secara sukarela. Bot pengambil yang dimulakan oleh pengguna (apabila seseorang meminta pembantu AI membuka sesuatu halaman) mungkin dilayan secara berbeza oleh sesetengah pengendali. Gunakan peraturan tembok api atau pelayan jika anda memerlukan penguatkuasaan."
  - q: "Di mana robots.txt diletakkan?"
    a: "Di akar domain anda: https://yourdomain.com/robots.txt. Setiap subdomain memerlukan failnya sendiri."
  - q: "Bagaimana cara mengujinya?"
    a: "Gunakan penyemak robots.txt untuk perangkak AI kami yang percuma. Ia membaca fail anda mengikut peraturan robots.txt standard dan menunjukkan status setiap bot."
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "Tidak pasti apa yang dibenarkan oleh robots.txt anda? Semak dalam beberapa saat dengan penyemak perangkak AI percuma."
  button: "Buka penyemak percuma"
  to: "/tools/robots-checker"
translatedFrom: "5f1c354260ff169d"
---

**robots.txt** ialah fail teks biasa di akar laman web anda yang memberitahu perangkak bahagian mana di laman itu yang boleh diambilnya. Untuk keterlihatan AI, ia penting dengan cara yang baharu: sesetengah perangkak AI mencari sumber untuk dipetik dalam jawapan, dan jika anda menyekatnya, kemungkinan anda disebut jauh lebih rendah.

::callout{type="tip" title="Semak fail anda dahulu"}
Gunakan [penyemak robots.txt untuk perangkak AI yang percuma](/tools/robots-checker) untuk melihat bot mana di bawah yang boleh mencapai halaman utama anda sekarang.
::

## Tiga kerja yang dilakukan oleh perangkak AI

| Kerja | Apa yang berlaku | Jika disekat |
|---|---|---|
| **Carian dan jawapan** | Perangkak mengindeks halaman supaya pembantu AI boleh menemui dan memetiknya | Kemungkinan anda dipetik dalam jawapan pembantu AI itu jauh lebih rendah |
| **Pengambilan atas permintaan pengguna** | Seseorang meminta pembantu AI membuka sesuatu halaman, lalu sebuah bot pengambil melawat halaman itu | Pembantu AI mungkin tidak dapat membaca halaman anda apabila diminta |
| **Latihan** | Kandungan dikumpul untuk membina atau menambah baik model | Kandungan anda tidak digunakan untuk latihan (oleh perangkak yang mematuhi peraturan itu) |

## Jadual rujukan perangkak AI dan perangkak carian

Nama dan tingkah laku adalah seperti yang didokumenkan oleh setiap pengendali pada masa panduan ini ditulis. Sahkan dengan halaman pengendali itu sebelum bergantung padanya, kerana ia berubah.

| Token user-agent | Pengendali | Kerja | Jika matlamat anda untuk disyorkan |
|---|---|---|---|
| `Googlebot` | Google | Merangkak (crawl) untuk carian, juga sumber bagi AI Overviews | Benarkan |
| `Bingbot` | Microsoft | Carian Bing, yang membekalkan maklumat kepada Copilot | Benarkan |
| `OAI-SearchBot` | OpenAI | Memaparkan laman web dalam carian ChatGPT | Benarkan |
| `ChatGPT-User` | OpenAI | Mengambil halaman apabila pengguna ChatGPT meminta | Benarkan |
| `GPTBot` | OpenAI | Mengumpul data latihan | Pilihan anda |
| `Claude-SearchBot` | Anthropic | Menambah baik hasil carian Claude | Benarkan |
| `Claude-User` | Anthropic | Mengambil halaman apabila pengguna Claude meminta | Benarkan |
| `ClaudeBot` | Anthropic | Mengumpul data latihan | Pilihan anda |
| `PerplexityBot` | Perplexity | Mengindeks halaman yang boleh dipetik oleh Perplexity | Benarkan |
| `Perplexity-User` | Perplexity | Mengambil halaman apabila pengguna meminta | Benarkan |
| `Google-Extended` | Google | Token kawalan: penggunaan kandungan untuk Gemini dan kegunaan AI tertentu | Pilihan anda (tidak menjejaskan Carian Google) |
| `Applebot-Extended` | Apple | Token kawalan: penggunaan kandungan untuk model AI Apple | Pilihan anda |
| `CCBot` | Common Crawl | Set data web awam yang digunakan secara meluas untuk latihan model | Pilihan anda |
| `Meta-ExternalAgent` | Meta | Mengumpul kandungan untuk model Meta AI | Pilihan anda |
| `Bytespider` | ByteDance | Mengumpul kandungan untuk produk AI ByteDance | Pilihan anda |
| `Amazonbot` | Amazon | Alexa dan jawapan AI Amazon | Benarkan jika berkaitan |

## Peraturan salin dan tampal untuk tiga matlamat biasa

### Matlamat 1: kelihatan di mana-mana (dan benarkan latihan)

Inilah juga yang anda dapat jika tiada robots.txt langsung. Pastikan bahagian peribadi terus disekat.

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### Matlamat 2: dipetik dalam jawapan AI, tetapi tidak menyertai latihan model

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

Perangkak carian dan jawapan (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot dan lain-lain) tidak disebut, jadi ia mengikut peraturan `*` dan boleh membaca halaman awam anda.

### Matlamat 3: sekat semua perangkak AI

Pilih ini hanya jika anda tidak mahu mana-mana produk AI menggunakan atau memetik kandungan anda, dan anda menerima bahawa anda mungkin tidak akan disyorkan.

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

## Pilihan mana yang sesuai dengan perniagaan anda?

| Jenis perniagaan | Pilihan biasa | Sebab |
|---|---|---|
| Perniagaan tempatan, kedai, restoran, klinik | Matlamat 1 atau 2 | Anda mahu ditemui dan disyorkan |
| Kedai dalam talian | Matlamat 1 atau 2 | Fakta produk dalam jawapan AI boleh membawa pembeli |
| Penerbit dengan kandungan berbayar | Matlamat 2 atau 3 | Lindungi nilai kandungan; timbangkan harganya dari segi keterlihatan |
| Laman web peribadi atau untuk ahli sahaja | Matlamat 3 serta log masuk | Pastikan kandungan tidak masuk ke dalam indeks awam |

## Angka di sebalik robots.txt

Google mendokumenkan had yang tepat tentang cara ia membaca fail ini. Perangkak lain mungkin berbeza, tetapi angka ini ialah garis asas yang selamat.

::stat-row
---
items:
  - value: "500 KiB"
    label: "Saiz maksimum robots.txt yang dibaca oleh Google. Peraturan selepas had itu diabaikan."
    source: "Google Search Central, spesifikasi robots.txt"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24 jam"
    label: "Tempoh Google biasanya menyimpan robots.txt anda dalam cache, jadi sesuatu perubahan boleh mengambil masa sehingga sehari untuk dikesan."
    source: "Google Search Central, spesifikasi robots.txt"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50,000 URL"
    label: "Jumlah maksimum bagi setiap fail peta laman (atau 50 MB tanpa mampatan). Laman web yang lebih besar menggunakan beberapa peta laman."
    source: "Google Search Central, membina peta laman"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## Apa yang berlaku apabila robots.txt tiada atau rosak

Cara fail itu dihantar oleh pelayan sama pentingnya dengan kandungannya. Beginilah cara Google menangani setiap respons; perangkak lain berbeza-beza, jadi uji perangkak yang penting bagi anda.

| Apa yang dipulangkan oleh pelayan anda untuk /robots.txt | Apa yang Google lakukan | Risiko kepada anda |
|---|---|---|
| **200 dengan peraturan** | Mengikut peraturan itu | Tiada, jika peraturannya betul |
| **404 atau 4xx yang lain (bukan 429)** | Menganggap tiada fail: tiada sekatan | Semuanya boleh dirangkak, termasuk bahagian peribadi |
| **Ubah hala** (sehingga lima lompatan) | Mengikutinya; selepas itu, menganggapnya sebagai 404 | Gelung ubah hala menghapuskan peraturan anda tanpa anda sedari |
| **5xx atau 429** | Berhenti merangkak buat sementara sehingga 12 jam, kemudian menggunakan salinan baik yang terakhir sehingga 30 hari | Pelayan yang rosak boleh menyebabkan rangkakan seluruh laman web tersekat |
| **Tamat masa atau ralat DNS** | Biasanya berhenti merangkak sehingga masalah itu dibaiki | Rangkakan dan petikan AI kedua-duanya terhenti |

## Tempat mengubahnya di platform biasa

Menu berubah, jadi cari nama terkini dalam halaman bantuan platform anda.

| Platform | Tempat robots.txt biasanya berada | Perangkap biasa |
|---|---|---|
| **WordPress** | Fail maya yang disunting melalui pemalam SEO anda, atau fail sebenar di akar laman | Tetapan keselamatan atau privasi yang meminta perangkak menjauhi seluruh laman |
| **Shopify** | Fail yang dijana dan boleh anda ubah suai dengan templat | Menyangka anda tidak boleh menyuntingnya, atau merosakkan peraturan lalai apabila anda menyuntingnya |
| **Wix** | Boleh disunting di bahagian alat SEO dalam papan pemuka anda | Membiarkan tetapan staging atau “hide from search” (sembunyikan daripada carian) terus dihidupkan |
| **Squarespace** | Dijana secara automatik, dengan suntingan yang terhad | Tersilap menggunakan suis keterlihatan carian untuk seluruh laman |
| **Laman web tersuai atau pengehosan sendiri** | Fail teks di akar laman | Memuat naiknya ke dalam subfolder, tempat yang tidak akan diperiksa oleh perangkak |
| **Cloudflare atau CDN lain** | Bukan dalam robots.txt: dalam tetapan bot atau perangkak AI | Sekatan bot AI satu klik yang mengatasi apa yang dibenarkan oleh robots.txt |

## Kesilapan disusun mengikut tahap kerosakan

Susunan editorial kami tentang betapa besar kerugian akibat setiap kesilapan bagi perniagaan yang mahu ditemui.

::ranking-table
---
title: "Kesilapan robots.txt dan perangkak (penilaian editorial)"
scoreLabel: "Kerosakan"
headers: ["Kekerapan", "Mudah dikesan?"]
rows:
  - name: "Disallow: / untuk seluruh laman yang tertinggal daripada peringkat pembangunan atau staging"
    score: 98
    cells: ["Kerap", "Mudah dengan penyemak"]
  - name: "CDN atau tembok api yang menyekat bot AI dan bot yang tidak dikenali"
    score: 90
    cells: ["Kerap", "Sukar: tidak kelihatan dalam robots.txt"]
  - name: "Menyekat perangkak carian (OAI-SearchBot, PerplexityBot) sedangkan niatnya hanya untuk menyekat latihan"
    score: 84
    cells: ["Kerap", "Mudah dengan penyemak"]
  - name: "Ralat pelayan atau gelung ubah hala pada /robots.txt"
    score: 78
    cells: ["Sekali-sekala", "Sederhana"]
  - name: "Peraturan dalam fail subdomain yang salah"
    score: 62
    cells: ["Sekali-sekala", "Sederhana"]
  - name: "Fail melebihi 500 KiB, jadi peraturan di bahagian akhir diabaikan"
    score: 40
    cells: ["Jarang", "Sederhana"]
---
::

## Peraturan yang sering mengelirukan orang

1. **Satu kumpulan bagi setiap user-agent.** Bot mengikut kumpulan paling khusus yang menamakannya. Jika `GPTBot` mempunyai kumpulannya sendiri, peraturan `*` tidak lagi terpakai kepadanya.
2. **Susunan peraturan tidak menentukan.** Peraturan sepadan yang paling panjang menang, dan `Allow` menang jika seri.
3. **`Disallow:` yang kosong membenarkan semuanya.** `Disallow: /` menyekat semuanya.
4. **Setiap subdomain memerlukan failnya sendiri.** `shop.yourdomain.com/robots.txt` ialah fail yang berasingan.
5. **Jangan bergantung pada robots.txt untuk keselamatan.** Halaman yang disekat oleh robots.txt masih boleh dipautkan dan dilihat oleh orang.
6. **robots.txt menyekat rangkakan, bukan pengindeksan.** Untuk memastikan sesuatu halaman tidak muncul dalam hasil carian, gunakan peraturan `noindex` pada halaman yang boleh dicapai oleh perangkak.

## Satu lagi tempat bot disekat: tembok api atau CDN anda

Banyak laman web menyekat bot AI tanpa sebarang peraturan robots.txt. Pemalam keselamatan, tembok api aplikasi web dan CDN boleh mencabar atau menolak bot yang tidak dikenali, dan sesetengah CDN menawarkan sekatan bot AI satu klik yang mungkin dihidupkan secara lalai untuk laman web baharu. Jika penyemak menyatakan “Dibenarkan” tetapi pembantu AI masih tidak dapat membaca halaman anda, periksa:

- Tetapan bot atau perangkak AI pada CDN atau tembok api anda.
- Pemalam keselamatan WordPress yang mempunyai perlindungan bot.
- Had kadar atau sekatan negara di peringkat pengehosan.

## Mengesahkan ia berjaya

::process-steps
---
title: "Semakan empat langkah"
items:
  - title: "Buka robots.txt anda"
    body: "Lawati https://yourdomain.com/robots.txt dalam pelayar dan baca kandungannya. Jika anda melihat halaman HTML, fail itu tiada."
  - title: "Jalankan penyemak"
    body: "Gunakan penyemak perangkak AI percuma untuk melihat status setiap bot bagi halaman utama anda."
  - title: "Semak log pelayan anda"
    body: "Cari nama perangkak dalam log anda untuk mengesahkan bahawa ia melawat dan menerima respons biasa."
  - title: "Uji pembantu AI"
    body: "Minta pembantu AI yang mempunyai carian merumuskan satu halaman di laman web anda dan lihat sama ada ia dapat membacanya."
---
::

## Langkah seterusnya

Baca [llms.txt diterangkan](/learn/llms-txt-explained) untuk satu lagi fail yang sering ditanya orang, dan [cara pembantu AI memilih siapa yang disyorkan](/learn/how-ai-assistants-choose-who-to-recommend) untuk gambaran yang lebih besar. Penyemak itu membaca satu fail sahaja. [Semakan laman web percuma](/free-check) juga menunjukkan perangkak AI mana yang boleh membaca laman web anda, berserta isu teknikalnya yang lain.
