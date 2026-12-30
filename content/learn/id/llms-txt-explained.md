---
title: "Penjelasan llms.txt: apa yang dilakukannya, apa yang tidak"
description: "Apa itu llms.txt, cara menulisnya, siapa yang benar-benar membacanya, dan mengapa file ini sebaiknya menjadi tambahan kecil, bukan strategi GEO utama Anda."
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "llms.txt adalah konvensi yang masih berupa usulan: sebuah file Markdown di yourdomain.com/llms.txt yang merangkum situs Anda untuk alat AI dan menautkan ke halaman-halaman terbaik Anda."
  - "Sejauh yang kami ketahui, penyedia AI besar belum mengonfirmasi bahwa mereka memakainya saat menjawab pertanyaan, dan Google menyatakan tidak memakainya untuk Search."
  - "Menambahkannya murah dan mungkin membantu agen serta alat pengembang yang memang membacanya, jadi file ini tambahan kecil yang masuk akal, tetapi bukan cara untuk mendongkrak peringkat atau rekomendasi."
  - "Halaman yang jelas, data terstruktur, dan akses perayap jauh lebih penting."
faq:
  - q: "Apakah ChatGPT, Gemini, atau Claude memakai llms.txt?"
    a: "Kami belum mengetahui adanya konfirmasi dari penyedia besar bahwa mereka membaca llms.txt untuk memilih jawaban, dan Google menyatakan tidak memakainya untuk Search. Sebagian alat, asisten pemrograman, dan agen memang membacanya. Periksa dokumentasi penyedia untuk status terbarunya."
  - q: "Apakah llms.txt sama dengan robots.txt?"
    a: "Tidak. robots.txt memberi tahu perayap apa yang boleh dan tidak boleh mereka ambil. llms.txt adalah ringkasan yang bisa dibaca manusia dan mesin, yang menunjuk ke halaman-halaman Anda yang paling berguna. File ini tidak memblokir atau mengizinkan apa pun."
  - q: "Perlukah saya menambahkannya?"
    a: "Hanya butuh beberapa menit dan tidak merugikan, jadi ya jika Anda punya waktu, tetapi hanya setelah hal-hal dasarnya beres: halaman yang bisa dirayapi (crawl), fakta yang jelas, markup schema, dan akses perayap AI."
  - q: "Apa itu llms-full.txt?"
    a: "File pendamping opsional yang lebih panjang, berisi teks lengkap halaman-halaman utama di satu tempat, untuk alat yang lebih suka menyerap semuanya sekaligus."
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Buat llms.txt yang rapi dalam dua menit dengan generator gratis, lalu periksa seluruh situs Anda."
  button: "Buka generator llms.txt"
  to: "/tools/llms-txt-generator"
translatedFrom: "c35a4bc0570ab969"
---

**llms.txt** adalah sebuah usulan, yang dipublikasikan oleh Jeremy Howard pada September 2024 dan dijelaskan di llmstxt.org, berupa file Markdown sederhana di root situs web Anda. File ini memberi alat AI ringkasan yang singkat dan rapi tentang siapa Anda serta tautan ke halaman-halaman yang paling penting, tanpa gangguan dari menu, skrip, dan iklan.

## Seperti apa bentuk filenya

```markdown
# Blue Door Cafe

> Specialty coffee and brunch in Mong Kok, Hong Kong. Open daily 8am to 6pm.
> Dine-in, takeaway and same-day delivery within Kowloon.

## Menu and prices
- [Drinks](https://bluedoor.example/drinks): espresso, filter and seasonal drinks
- [Brunch](https://bluedoor.example/brunch): all-day brunch menu

## Visit us
- [Location and hours](https://bluedoor.example/visit): address, map, opening hours
- [Delivery](https://bluedoor.example/delivery): areas, fees and cut-off times
```

Strukturnya terdiri dari empat bagian: judul, ringkasan satu paragraf dalam blok kutipan, detail opsional, lalu bagian-bagian berisi tautan dengan catatan singkat.

## Apakah ini membantu? Penilaian yang jujur

| Pertanyaan | Apa yang diketahui |
|---|---|
| Apakah ini standar resmi? | Bukan. Ini usulan dari komunitas. |
| Apakah penyedia AI besar menyatakan membacanya untuk memilih jawaban? | Sejauh yang kami ketahui, tidak. Periksa dokumentasi mereka untuk kabar terbaru. |
| Apakah Google memakainya untuk Search? | Google menyatakan tidak. |
| Apakah ada yang memakainya? | Sebagian alat pengembang, asisten pemrograman, dan framework agen mengambilnya untuk mendapatkan dokumentasi dalam bentuk yang rapi. |
| Bisakah ini merugikan? | Sangat kecil kemungkinannya, jika isinya akurat dan sesuai dengan situs Anda. |
| Apakah sepadan dengan usahanya? | Ya, meski kecil, setelah hal-hal mendasarnya beres. |

::callout{type="warning" title="Jangan melebih-lebihkan manfaatnya"}
Waspadalah terhadap siapa pun yang menjual llms.txt sebagai cara untuk mendapat peringkat di ChatGPT. Asisten memilih sumber berdasarkan pencarian dan sinyal kualitas, seperti dijelaskan di [cara asisten AI memilih siapa yang direkomendasikan](/learn/how-ai-assistants-choose-who-to-recommend).
::

## llms.txt vs robots.txt vs sitemap.xml vs schema

| File atau markup | Tujuan | Pembaca | Efek |
|---|---|---|---|
| `robots.txt` | Mengizinkan atau memblokir perayapan | Semua perayap | Dijalankan oleh perayap yang mematuhinya |
| `sitemap.xml` | Mencantumkan URL yang Anda ingin dirayapi | Mesin pencari | Membantu halaman ditemukan |
| `llms.txt` | Merangkum situs Anda dan menunjuk ke halaman-halaman utama | Alat AI yang membacanya | Opsional, belum dikonfirmasi oleh sebagian besar penyedia |
| Schema (JSON-LD) | Menjelaskan fakta di sebuah halaman dalam bentuk terstruktur | Mesin pencari dan sistem AI | Membantu mesin membaca fakta dengan benar |

Lihat [perayap AI dan robots.txt](/learn/ai-crawlers-robots-txt) dan [panduan markup schema](/learn/schema-markup-guide).

## Cara menulis llms.txt yang baik

::checklist
---
title: "Daftar periksa llms.txt"
items:
  - "Gunakan nama bisnis atau situs sebagai satu-satunya judul (heading) bertanda #."
  - "Tulis ringkasan berupa fakta apa adanya: apa yang Anda kerjakan, di mana, untuk siapa. Tanpa slogan."
  - "Cantumkan hanya halaman yang paling berguna, bukan semua halaman."
  - "Beri setiap tautan catatan singkat tentang isinya."
  - "Gunakan URL lengkap, dan pastikan setiap tautan berfungsi."
  - "Jaga agar tetap akurat dan perbarui saat harga, jam buka, atau layanan berubah."
  - "Letakkan di root agar bisa dibuka di yourdomain.com/llms.txt."
---
::

Anda bisa membuatnya tanpa menulis Markdown sendiri dengan [generator llms.txt gratis](/tools/llms-txt-generator).

## Di mana meletakkannya di platform yang umum

| Platform | Cara yang umum |
|---|---|
| WordPress | Plugin yang menyajikan file teks biasa di root, atau unggah lewat pengelola file di hosting Anda |
| Shopify | Shopify tidak menyajikan sembarang file di root, jadi gunakan redirect URL ke file yang di-hosting di tempat lain atau aplikasi yang mendukungnya |
| Wix | Gunakan redirect URL ke file yang di-hosting di tempat lain, atau opsi file kustom dari Wix jika tersedia di paket Anda |
| Situs kustom | Letakkan `llms.txt` di root web Anda |

Kemampuan platform bisa berubah, jadi periksa opsi terbaru di platform Anda.

## Perbandingan llms.txt dan llms-full.txt

| | llms.txt | llms-full.txt |
|---|---|---|
| **Isinya** | Ringkasan singkat dan daftar tautan pilihan | Teks lengkap halaman-halaman utama dalam satu file |
| **Ukuran** | Kecil, satu atau dua layar | Bisa besar |
| **Paling cocok untuk** | Setiap situs yang menginginkan pintu masuk yang rapi | Situs dokumentasi, pusat bantuan, dan situs referensi |
| **Risiko** | Rendah | Menduplikasi konten; harus selalu sinkron dengan situs |
| **Kesimpulan untuk usaha kecil** | Layak ditambahkan setelah hal-hal dasarnya beres | Biasanya tidak perlu |

## Perlukah Anda menambahkannya? Tabel keputusan singkat

| Situasi Anda | Tambahkan llms.txt? | Alasannya |
|---|---|---|
| Perayap AI diblokir dan Anda tidak menyadarinya | **Belum.** Perbaiki aksesnya dulu | File yang tidak bisa dijangkau siapa pun tidak ada gunanya |
| Fakta di halaman Anda minim atau tidak konsisten | **Belum.** Perbaiki halamannya dulu | llms.txt hanya menunjuk ke apa yang sudah ada |
| Dasarnya sudah kuat, bisnis lokal atau usaha kecil | **Ya, sebagai tambahan berbiaya rendah** | Sepuluh menit kerja, hampir tanpa risiko |
| Situs dokumentasi, pengembang, atau perangkat lunak | **Ya** | Alat pengembang adalah pembaca utama yang diketahui |
| Situs besar dengan ribuan halaman | **Ya, dengan kurasi** | Soroti 10 sampai 30 halaman yang penting |

## Di mana kesalahan llms.txt terjadi

Peringkat redaksi kami tentang kesalahan yang membuat file ini tidak berguna atau menyesatkan.

::ranking-table
---
title: "Kesalahan llms.txt (penilaian redaksi)"
scoreLabel: "Kerugian"
headers: ["Mengapa penting", "Mudah diperbaiki?"]
rows:
  - name: "Tautan ke halaman yang diblokir, rusak, atau dialihkan"
    score: 90
    cells: ["Mengarahkan alat ke jalan buntu", "Ya"]
  - name: "Fakta yang tidak cocok dengan situs web Anda"
    score: 86
    cells: ["Menciptakan sumber yang saling bertentangan", "Ya"]
  - name: "Mencantumkan semua halaman, bukan yang penting saja"
    score: 70
    cells: ["Menenggelamkan hal yang penting", "Ya"]
  - name: "Slogan pemasaran, bukan fakta apa adanya"
    score: 64
    cells: ["Tidak ada yang berguna untuk dikutip", "Ya"]
  - name: "Tidak pernah memperbaruinya"
    score: 62
    cells: ["Harga dan jam buka lama tetap tayang", "Perlu pengingat"]
  - name: "Menaruhnya di subfolder, bukan di root"
    score: 55
    cells: ["Alat tidak akan mencarinya di sana", "Ya"]
---
::

## Menguji file Anda

::process-steps
---
title: "Tes tiga langkah"
items:
  - title: "Buka di browser"
    body: "Kunjungi yourdomain.com/llms.txt. Anda semestinya melihat teks biasa, bukan halaman web atau pesan error."
  - title: "Klik setiap tautan"
    body: "Setiap tautan harus membuka halaman yang benar dengan respons normal, bukan rangkaian redirect atau halaman login."
  - title: "Bandingkan dengan situs Anda"
    body: "Pastikan harga, jam buka, dan alamat cocok dengan halaman yang tayang, dan gunakan alat pemeriksa untuk memastikan file itu ditemukan."
---
::

## Prioritas: apa yang perlu dilakukan sebelum llms.txt

1. Pastikan perayap pencarian AI bisa menjangkau halaman Anda ([panduan](/learn/ai-crawlers-robots-txt)).
2. Tuliskan fakta-fakta utama Anda dalam teks yang jelas di halaman Anda.
3. Tambahkan [markup schema](/learn/schema-markup-guide).
4. Dapatkan penyebutan yang konsisten di situs tepercaya lainnya.
5. Setelah itu, tambahkan llms.txt.

## Langkah selanjutnya

Buat filenya dengan [generator gratis](/tools/llms-txt-generator), unggah, lalu pastikan file itu bisa dibuka dengan [pemeriksa bot AI](/tools/robots-checker), yang juga memberi tahu apakah llms.txt ditemukan. llms.txt hanyalah satu bagian kecil: [pemeriksaan situs web gratis](/free-check) menunjukkan semua yang ditemukan Google dan asisten AI di situs Anda.
