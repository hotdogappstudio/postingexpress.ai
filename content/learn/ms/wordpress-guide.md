---
title: "Panduan SEO dan GEO untuk WordPress dan WooCommerce"
description: "Tingkatkan SEO dan keterlihatan AI WordPress: sambungkan blog ke PostingExpress.ai tanpa pemalam, gunakan bersama Yoast atau Rank Math dan sediakan penerbitan."
level: intermediate
topic: ecommerce
published: "2026-12-08"
updated: "2026-12-14"
readMinutes: 6
paths: ["platform:3"]
takeaways:
  - "WordPress memberi anda kawalan paling banyak, tetapi SEO bergantung pada tetapan, pemalam dan pengehosan yang anda pilih dan selenggara sendiri."
  - "Gunakan satu pemalam SEO (Yoast SEO, Rank Math atau All in One SEO), tema yang pantas dan pengehosan yang baik, dan pastikan semuanya sentiasa dikemas kini."
  - "Kedai WooCommerce memerlukan perihalan produk yang unik, schema produk, teks alt dan panduan membeli."
  - "PostingExpress.ai tidak memerlukan pemalam: anda menyambungkan blog anda dengan kata laluan aplikasi WordPress, dan menampal tajuk serta perihalan yang kami tulis ke dalam pemalam SEO anda sendiri."
faq:
  - q: "Adakah ia berfungsi dengan cache halaman?"
    a: "Ya. Artikel diterbitkan sebagai hantaran WordPress biasa, jadi pemalam cache anda melayannya seperti mana-mana hantaran yang anda tulis sendiri."
  - q: "Bolehkah saya membuat asal artikel atau pembaikan?"
    a: "Ya. Artikel yang diterbitkan ialah hantaran WordPress biasa yang boleh anda edit, batalkan penerbitannya atau padam di admin WordPress anda. Pembaikan pula ialah teks yang anda tampal sendiri, jadi anda boleh menukarnya semula dengan cara yang sama."
  - q: "Adakah data saya selamat?"
    a: "Kata laluan aplikasi bukan kata laluan log masuk anda. Ia hanya boleh menerbitkan melalui antara muka WordPress sendiri, anda boleh membatalkannya pada bila-bila masa dalam profil WordPress anda, dan kami menyimpannya dalam bentuk tersulit."
  - q: "Apa yang saya perlukan?"
    a: "Laman web WordPress yang dihoskan sendiri dengan alamat https yang selamat, dan pengguna WordPress yang dibenarkan menerbitkan hantaran: “Author”, “Editor” atau “Administrator”."
  - q: "Adakah ia berfungsi dengan Elementor dan editor blok?"
    a: "Ya. Artikel tiba sebagai hantaran biasa, yang boleh anda buka dan edit dalam mana-mana editor yang digunakan oleh laman web anda."
related: ["shopify-guide", "wix-guide", "schema-markup-guide", "ai-crawlers-robots-txt"]
cta:
  text: "Semak laman web WordPress anda secara percuma dan lihat apa yang perlu dibaiki dahulu."
  button: "Semak laman web saya percuma"
translatedFrom: "17e448e4c43a696f"
---

WordPress menggerakkan sebahagian besar laman web di dunia dan memberi anda kawalan penuh ke atas SEO. Kawalan itu datang bersama tanggungjawab: pilihan anda tentang tema, pemalam dan pengehosan menentukan sebaik mana prestasi laman web anda. Panduan ini merangkumi keutamaan umum SEO WordPress dan cara menyambungkan PostingExpress.ai.

## SEO WordPress sepintas lalu

| Perkara | Pendekatan yang disyorkan |
|---|---|
| Pemalam SEO | Salah satu daripada Yoast SEO, Rank Math atau All in One SEO (bukan beberapa serentak) |
| Tema | Tema yang ringan, pantas dan mesra mudah alih |
| Pengehosan | Pengehosan yang boleh diharap dan pantas dengan HTTPS |
| Pautan kekal (Permalinks) | Struktur “Post name” (nama pos) untuk URL yang mudah dibaca |
| Cache | Pemalam cache untuk meningkatkan kelajuan |
| Imej | Dimampatkan, dengan teks alt |
| Peta laman | Dijana oleh pemalam SEO anda; hantar ke Google Search Console: [lihat caranya](/learn/google-search-console-setup) |
| Keselamatan | Pastikan teras WordPress, tema dan pemalam sentiasa dikemas kini; gunakan pemalam keselamatan dengan berhati-hati |
| Schema | Disediakan oleh pemalam SEO anda; tambah di tempat yang perlu |

## Sebelum anda bermula

Anda memerlukan laman web WordPress yang dihoskan sendiri dengan alamat https yang selamat, dan pengguna WordPress yang dibenarkan menerbitkan hantaran: “Author”, “Editor” atau “Administrator”. Penyambungan mengambil masa beberapa minit, dan anda hanya perlu melakukannya sekali.

## Langkah 1: Sambungkan blog anda

[Semakan percuma untuk laman web WordPress anda](/free-check) hanya memerlukan alamatnya. Penyambungan pula ialah langkah yang membolehkan PostingExpress.ai menerbitkan artikel ke blog WordPress anda. Tiada pemalam yang perlu dipasang: anda melakukannya sekali sahaja, dari Integrasi dalam papan pemuka anda, dengan kata laluan aplikasi. [Halaman Integrasi](/integrations) membandingkan apa yang anda dapat pada setiap platform.

::process-steps
---
items:
  - title: "Buka profil anda"
    body: "Log masuk ke admin WordPress anda dan pergi ke “Users”, kemudian “Profile”. Untuk menerbitkan sebagai pengguna lain, pergi ke “Users”, kemudian “Edit” bagi pengguna itu."
  - title: "Buat kata laluan aplikasi"
    body: "Tatal ke “Application Passwords”, taip nama PostingExpress dan tekan “Add New Application Password”."
  - title: "Salin kata laluan itu"
    body: "Salin kata laluan yang ditunjukkan oleh WordPress. Ia bukan kata laluan log masuk anda."
  - title: "Tampal ke dalam PostingExpress.ai"
    body: "Dalam papan pemuka anda, buka Integrasi, pilih WordPress dan masukkan alamat blog anda, nama pengguna WordPress anda dan kata laluan aplikasi itu."
---
::

::callout{type="tip"}
Kata laluan aplikasi hanya boleh menerbitkan melalui antara muka WordPress sendiri. Anda boleh membatalkannya pada bila-bila masa di tempat yang sama, dan kami menyimpannya dalam bentuk tersulit.
::

## Langkah 2: Berfungsi dengan pemalam SEO anda

Sudah menggunakan Yoast SEO, Rank Math atau All in One SEO? Teruskan. PostingExpress.ai tidak menambah apa-apa pada laman web anda yang boleh bercanggah dengannya: anda menampal tajuk dan perihalan yang kami tulis ke dalam medan pemalam SEO anda sendiri. Untuk melihat rupa cadangan itu, buka [contoh laporan SEO dan GEO](/results).

| Pemalam SEO | Apa yang diuruskannya | Catatan |
|---|---|---|
| Yoast SEO | Tajuk, perihalan, peta laman, schema | Digunakan secara meluas |
| Rank Math | Sama, dengan lebih banyak pilihan schema terbina dalam | Alternatif yang popular |
| All in One SEO | Sama | Satu lagi pilihan yang sudah lama bertapak |

Gunakan satu sahaja pada satu masa, kerana beberapa pemalam serentak boleh menghasilkan tag dan schema yang berganda.

## Langkah 3: Sediakan penerbitan

- Setiap artikel mendapat tarikh dalam kalendar anda. Dalam Tetapan, pilih sama ada artikel baharu menunggu kelulusan anda atau terbit sendiri pada tarikhnya.
- Anda boleh mengedit mana-mana artikel sebelum ia diterbitkan.
- Artikel diterbitkan dengan gambarnya sebagai imej utama, atas nama pengguna WordPress yang anda gunakan untuk menyambung.
- Bilangan artikel yang ditulis untuk anda setiap bulan bergantung pada pelan anda: lihat [pelan dan harga](/pricing).

## Langkah 4: Kedai WooCommerce

Jika anda menjual dengan WooCommerce, halaman produk memerlukan perhatian tambahan.

| Tugas | Mengapa ia membantu |
|---|---|
| Perihalan produk dan kategori yang lebih baik, ditulis untuk carian | Teks yang unik dan berguna, bukan teks salinan daripada pembekal |
| Teks alt imej untuk setiap foto produk | Carian imej dan kebolehcapaian |
| Schema produk dengan harga, stok dan ulasan | Layak untuk hasil carian yang lebih kaya dan fakta yang lebih jelas untuk AI |
| Panduan membeli yang berpaut ke produk anda | Menangkap carian “terbaik” dan carian perbandingan |
| Struktur kategori yang kemas | Membantu perangkak dan pembeli |
| Halaman produk yang pantas | Pengalaman dan penukaran yang lebih baik |

## Senarai semak kesediaan AI untuk WordPress

::checklist
---
title: "Bersedia untuk pembantu AI"
items:
  - "Semak bahawa robots.txt anda dan mana-mana pemalam keselamatan atau CDN tidak menyekat perangkak carian AI."
  - "Tambah schema untuk organisasi atau perniagaan tempatan anda, produk dan Soalan Lazim."
  - "Tulis bahagian Soalan Lazim yang menjawab soalan sebenar pelanggan dalam teks biasa."
  - "Paparkan nama penulis, tarikh dan butiran hubungan pada kandungan anda."
  - "Pastikan nama, alamat dan nombor telefon anda sama pada laman web anda dan Google Business Profile."
  - "Pertimbangkan untuk menambah llms.txt selepas perkara asas selesai."
---
::

## Pembaikan WordPress disusun mengikut nilai

Skor ini ialah penilaian editorial kami tentang kesan yang mungkin berbanding usaha bagi laman web WordPress kecil yang biasa, bukan data yang diukur.

::ranking-table
---
title: "Pembaikan SEO WordPress untuk laman web kecil (penilaian editorial)"
scoreLabel: "Keutamaan"
headers: ["Kesan", "Usaha", "Kos"]
rows:
  - name: "Pastikan “Discourage search engines” (halang enjin carian) dimatikan dan tiada apa-apa yang menyekat perangkak"
    score: 98
    cells: ["Sangat tinggi", "Rendah", "Percuma"]
  - name: "Kekalkan satu pemalam SEO dan beri setiap halaman penting tajuk dan perihalan yang unik"
    score: 92
    cells: ["Tinggi", "Rendah", "Percuma"]
  - name: "Gunakan tema yang pantas, pengehosan berkualiti dan pemalam cache"
    score: 86
    cells: ["Tinggi", "Sederhana", "Percuma hingga kos pengehosan"]
  - name: "Tukar kepada pautan kekal nama pos (dengan ubah hala jika laman web sudah lama)"
    score: 76
    cells: ["Sederhana", "Rendah hingga sederhana", "Percuma"]
  - name: "Mampatkan imej dan tambah teks alt"
    score: 74
    cells: ["Sederhana", "Sederhana", "Percuma hingga rendah"]
  - name: "Buang atau noindex halaman tag dan arkib yang nipis kandungannya"
    score: 66
    cells: ["Sederhana", "Rendah", "Percuma"]
  - name: "Pastikan teras WordPress, tema dan pemalam sentiasa dikemas kini"
    score: 64
    cells: ["Sederhana (keselamatan dan kelajuan)", "Rendah", "Percuma"]
  - name: "Tambah schema organisasi atau perniagaan tempatan, serta schema produk untuk WooCommerce"
    score: 62
    cells: ["Sederhana", "Rendah", "Percuma"]
---
::

## Memilih tema

Tema menentukan kelajuan, susun atur mudah alih dan kekemasan HTML. Bandingkan calon-calonnya sebelum anda membuat keputusan.

| Soalan | Tanda baik | Tanda amaran |
|---|---|---|
| **Seberat mana tema itu?** | Ringan; berfungsi dengan sedikit pemalam tambahan | Memerlukan banyak alat tambah untuk ciri asas |
| **Reka bentuk mudah alih** | Kelihatan elok dan dimuatkan dengan pantas pada telefon | Susun atur yang direka untuk desktop lalu dikecilkan |
| **Kelajuan halaman** | Lulus Core Web Vitals pada demo (ujilah sendiri) | Demo perlahan dengan slider dan animasi |
| **Kemas kini** | Dikemas kini secara tetap oleh pembangunnya | Tidak dikemas kini selama setahun atau lebih |
| **Pembina halaman** | Output yang kemas | Berpuluh-puluh pembalut (wrapper) bersarang bagi setiap elemen |
| **Schema dan pemalam SEO** | Berfungsi dengan pemalam SEO anda | Menambah schema sendiri yang bercanggah |

## Audit pemalam

Setiap pemalam menambah kod, risiko dan kadangkala tag yang berganda. Semak pemalam anda dua kali setahun.

| Jenis pemalam | Simpan berapa? | Semak |
|---|---|---|
| **SEO** | Satu | Tiada pemalam kedua yang menulis tajuk atau peta laman |
| **Cache** | Satu | Cache dikosongkan apabila halaman berubah |
| **Keselamatan** | Satu | Ia tidak menyekat perangkak carian atau AI |
| **Pemampatan imej** | Satu | Muat naik baharu dimampatkan secara automatik |
| **Pembina halaman** | Satu, jika perlu | Outputnya kemas dan pantas |
| **Yang lain-lain** | Sesedikit mungkin | Buang apa yang tidak anda gunakan |

## Pelan WordPress 30 hari

| Minggu | Fokus | Hasil |
|---|---|---|
| **1** | Semak tetapan perangkak; pilih satu pemalam SEO; tetapkan tajuk dan perihalan untuk lima halaman teratas | Kelihatan dan jelas |
| **2** | Kelajuan: cache, pemampatan imej, semakan tema, pembersihan pemalam | Laman web yang lebih pantas |
| **3** | Pautan kekal, halaman nipis, schema, bahagian Soalan Lazim, butiran penulis dan hubungan | Struktur dan kepercayaan |
| **4** | Sambungkan PostingExpress.ai; mula menerbit; tambah laman web ke Search Console; semak akses perangkak AI | Asas pertumbuhan berterusan sudah tersedia |

## Masalah SEO WordPress yang biasa

| Masalah | Mengapa ia penting | Pembaikan |
|---|---|---|
| Dua pemalam SEO aktif | Tag berganda atau bercanggah | Simpan satu sahaja |
| “Discourage search engines” ditanda | Menyekat pengindeksan sepenuhnya | Buang tandanya di Settings, Reading (Tetapan, Bacaan) |
| Tema perlahan atau terlalu banyak pemalam | Pengalaman halaman yang buruk | Ringkaskan dan gunakan cache |
| Pautan kekal lalai (?p=123) | URL yang sukar dibaca | Gunakan nama pos |
| Pemalam lapuk | Risiko keselamatan dan pepijat | Kemas kini secara tetap |
| Halaman tag dan kategori yang nipis | Halaman bernilai rendah diindeks | Tetapkan noindex atau tambah baik halaman itu |

## Soalan lazim

**Adakah ia berfungsi dengan cache halaman?** Ya. Artikel diterbitkan sebagai hantaran WordPress biasa, jadi pemalam cache anda melayannya seperti mana-mana hantaran yang anda tulis sendiri.

**Bolehkah saya membuat asal artikel atau pembaikan?** Ya. Artikel yang diterbitkan ialah hantaran WordPress biasa yang boleh anda edit, batalkan penerbitannya atau padam di admin WordPress anda. Pembaikan pula ialah teks yang anda tampal sendiri, jadi anda boleh menukarnya semula dengan cara yang sama.

**Adakah data saya selamat?** Kata laluan aplikasi bukan kata laluan log masuk anda. Ia hanya boleh menerbitkan melalui antara muka WordPress sendiri, anda boleh membatalkannya pada bila-bila masa dalam profil WordPress anda, dan kami menyimpannya dalam bentuk tersulit.

## Langkah seterusnya

Sambungkan blog anda, semak senarai tugasan yang pertama, dan tampal pembaikan yang pertama. Kemudian baca [perangkak AI dan robots.txt](/learn/ai-crawlers-robots-txt) dan [panduan penanda schema](/learn/schema-markup-guide).
