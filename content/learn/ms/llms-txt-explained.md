---
title: "llms.txt diterangkan: apa yang ia buat dan apa yang tidak"
description: "Apa itu llms.txt, cara menulisnya, siapa yang benar-benar membacanya, dan mengapa ia sepatutnya sekadar tambahan kecil, bukan strategi GEO utama anda."
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "llms.txt ialah satu konvensyen yang dicadangkan: fail Markdown di yourdomain.com/llms.txt yang meringkaskan laman web anda untuk alat AI dan memberi pautan ke halaman terbaik anda."
  - "Setakat yang kami tahu, penyedia AI utama belum mengesahkan bahawa mereka menggunakannya semasa menjawab soalan, dan Google menyatakan ia tidak menggunakannya untuk Carian Google."
  - "Menambahnya murah dan ia mungkin membantu ejen dan alat pembangun yang memang membacanya, jadi ia tambahan kecil yang munasabah, tetapi ia bukan pemacu kedudukan atau syor."
  - "Halaman yang jelas, data berstruktur dan akses perangkak jauh lebih penting."
faq:
  - q: "Adakah ChatGPT, Gemini atau Claude menggunakan llms.txt?"
    a: "Kami tidak mengetahui sebarang pengesahan daripada penyedia utama bahawa mereka membaca llms.txt untuk memilih jawapan, dan Google menyatakan ia tidak menggunakannya untuk Carian Google. Sesetengah alat, pembantu pengekodan dan ejen memang membacanya. Semak dokumentasi penyedia untuk status terkini."
  - q: "Adakah llms.txt sama dengan robots.txt?"
    a: "Tidak. robots.txt memberitahu perangkak apa yang boleh dan tidak boleh diambilnya. llms.txt ialah ringkasan yang boleh dibaca oleh manusia dan mesin, yang menunjuk ke halaman anda yang paling berguna. Ia tidak menyekat atau membenarkan apa-apa."
  - q: "Patutkah saya menambahnya?"
    a: "Ia hanya mengambil masa beberapa minit dan tidak mendatangkan mudarat, jadi ya jika anda ada masa, tetapi hanya selepas perkara asas: halaman yang boleh dirangkak (crawl), fakta yang jelas, penanda schema dan akses perangkak AI."
  - q: "Apakah itu llms-full.txt?"
    a: "Fail pelengkap pilihan yang lebih panjang, yang mengandungi teks penuh halaman utama di satu tempat, untuk alat yang lebih suka menyerap semuanya sekali gus."
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Cipta llms.txt yang kemas dalam dua minit dengan penjana percuma, kemudian semak seluruh laman web anda."
  button: "Buka penjana llms.txt"
  to: "/tools/llms-txt-generator"
translatedFrom: "c35a4bc0570ab969"
---

**llms.txt** ialah satu cadangan, yang diterbitkan oleh Jeremy Howard pada September 2024 dan diterangkan di llmstxt.org, untuk fail Markdown ringkas di akar laman web anda. Ia memberi alat AI ringkasan yang pendek dan kemas tentang siapa anda serta pautan ke halaman yang paling penting, tanpa kesesakan menu, skrip dan iklan.

## Rupa fail itu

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

Strukturnya ada empat bahagian: tajuk, ringkasan satu perenggan dalam blok petikan, butiran pilihan, kemudian bahagian-bahagian pautan dengan nota ringkas.

## Adakah ia membantu? Penilaian yang jujur

| Soalan | Apa yang diketahui |
|---|---|
| Adakah ia piawaian rasmi? | Tidak. Ia cadangan komuniti. |
| Adakah penyedia AI utama mengatakan mereka membacanya untuk memilih jawapan? | Setakat yang kami tahu, tidak. Semak dokumentasi mereka untuk perkembangan terkini. |
| Adakah Google menggunakannya untuk Carian Google? | Google menyatakan ia tidak menggunakannya. |
| Adakah sesiapa menggunakannya? | Sesetengah alat pembangun, pembantu pengekodan dan rangka kerja ejen mengambilnya untuk mendapatkan dokumentasi dalam bentuk yang kemas. |
| Bolehkah ia memudaratkan? | Sangat tidak mungkin, jika kandungannya tepat dan sepadan dengan laman web anda. |
| Adakah ia berbaloi dengan usahanya? | Ya, sedikit, selepas perkara asas selesai. |

::callout{type="warning" title="Jangan terlalu membesar-besarkannya"}
Berhati-hatilah dengan sesiapa yang menjual llms.txt sebagai cara untuk mendapat kedudukan dalam ChatGPT. Pembantu AI memilih sumber menggunakan carian dan isyarat kualiti, seperti yang diterangkan dalam [cara pembantu AI memilih siapa yang disyorkan](/learn/how-ai-assistants-choose-who-to-recommend).
::

## llms.txt vs robots.txt vs sitemap.xml vs penanda schema

| Fail atau penanda | Tujuan | Untuk siapa | Kesan |
|---|---|---|---|
| `robots.txt` | Membenarkan atau menyekat rangkakan | Semua perangkak | Dikuatkuasakan oleh perangkak yang mematuhinya |
| `sitemap.xml` | Menyenaraikan URL yang anda mahu dirangkak | Enjin carian | Membantu halaman ditemui |
| `llms.txt` | Meringkaskan laman web anda dan menunjuk ke halaman utama | Alat AI yang membacanya | Pilihan, belum disahkan oleh kebanyakan penyedia |
| Schema (JSON-LD) | Menerangkan fakta pada halaman dalam bentuk berstruktur | Enjin carian dan sistem AI | Membantu mesin membaca fakta dengan betul |

Lihat [perangkak AI dan robots.txt](/learn/ai-crawlers-robots-txt) dan [panduan penanda schema](/learn/schema-markup-guide).

## Cara menulis llms.txt yang baik

::checklist
---
title: "Senarai semak llms.txt"
items:
  - "Gunakan nama perniagaan atau laman web sebagai satu-satunya tajuk #."
  - "Tulis ringkasan sebagai fakta biasa: apa yang anda lakukan, di mana, untuk siapa. Tanpa slogan."
  - "Senaraikan hanya halaman anda yang paling berguna, bukan setiap halaman."
  - "Beri setiap pautan nota ringkas tentang kandungannya."
  - "Gunakan URL penuh, dan pastikan setiap pautan berfungsi."
  - "Pastikan ia tepat dan kemas kini apabila harga, waktu operasi atau perkhidmatan berubah."
  - "Letakkannya di akar supaya ia dibuka di yourdomain.com/llms.txt."
---
::

Anda boleh membinanya tanpa menulis Markdown sendiri dengan menggunakan [penjana llms.txt percuma](/tools/llms-txt-generator).

## Tempat meletakkannya di platform biasa

| Platform | Pendekatan biasa |
|---|---|
| WordPress | Pemalam yang menyajikan fail teks biasa di akar, atau muat naik melalui pengurus fail penyedia pengehosan anda |
| Shopify | Shopify tidak menyajikan fail sebarangan di akar, jadi gunakan ubah hala URL ke fail yang dihoskan atau aplikasi yang menyokongnya |
| Wix | Gunakan ubah hala URL ke fail yang dihoskan, atau pilihan fail tersuai Wix jika tersedia dalam pelan anda |
| Laman web tersuai | Letakkan `llms.txt` di akar web anda |

Keupayaan platform berubah, jadi semak pilihan terkini platform anda.

## Perbandingan llms.txt dan llms-full.txt

| | llms.txt | llms-full.txt |
|---|---|---|
| **Kandungannya** | Ringkasan pendek dan senarai pautan yang terpilih | Teks penuh halaman utama dalam satu fail |
| **Saiz** | Kecil, satu atau dua skrin | Boleh jadi besar |
| **Paling sesuai untuk** | Setiap laman web yang mahukan pintu masuk yang kemas | Laman dokumentasi, pusat bantuan dan laman rujukan |
| **Risiko** | Rendah | Menduplikasi kandungan; mesti sentiasa selari dengan laman web |
| **Kesimpulan untuk perniagaan kecil** | Berbaloi ditambah selepas perkara asas | Biasanya tidak perlu |

## Patutkah anda menambahnya? Jadual keputusan ringkas

| Situasi anda | Tambah llms.txt? | Sebab |
|---|---|---|
| Perangkak AI disekat dan anda tidak perasan | **Belum lagi.** Baiki akses dahulu | Fail yang tidak dapat dicapai oleh sesiapa tidak berguna |
| Fakta pada halaman anda terlalu sedikit atau tidak konsisten | **Belum lagi.** Baiki halaman dahulu | llms.txt hanya menunjuk kepada apa yang sudah ada |
| Asas yang kukuh, perniagaan tempatan atau kecil | **Ya, sebagai tambahan kos rendah** | Kerja sepuluh minit, hampir tiada keburukan |
| Laman dokumentasi, pembangun atau perisian | **Ya** | Alat pembangun ialah pembaca utama yang diketahui |
| Laman web besar dengan beribu-ribu halaman | **Ya, secara terpilih** | Tonjolkan 10 hingga 30 halaman yang penting |

## Di mana kesilapan llms.txt berlaku

Susunan editorial kami bagi kesilapan yang menjadikan fail itu tidak berguna atau mengelirukan.

::ranking-table
---
title: "Kesilapan llms.txt (penilaian editorial)"
scoreLabel: "Kerosakan"
headers: ["Mengapa ia penting", "Mudah dibaiki?"]
rows:
  - name: "Pautan ke halaman yang disekat, rosak atau diubah hala"
    score: 90
    cells: ["Menghantar alat ke jalan buntu", "Ya"]
  - name: "Fakta yang bercanggah dengan laman web anda"
    score: 86
    cells: ["Mewujudkan sumber yang bercanggah", "Ya"]
  - name: "Menyenaraikan setiap halaman dan bukannya halaman yang penting"
    score: 70
    cells: ["Menyembunyikan perkara yang penting", "Ya"]
  - name: "Slogan pemasaran dan bukannya fakta biasa"
    score: 64
    cells: ["Tiada apa-apa yang berguna untuk dipetik", "Ya"]
  - name: "Tidak pernah mengemas kininya"
    score: 62
    cells: ["Harga dan waktu operasi lama kekal dalam talian", "Perlukan peringatan"]
  - name: "Meletakkannya dalam subfolder dan bukannya di akar"
    score: 55
    cells: ["Alat tidak akan mencarinya di situ", "Ya"]
---
::

## Menguji fail anda

::process-steps
---
title: "Ujian tiga langkah"
items:
  - title: "Buka dalam pelayar"
    body: "Lawati yourdomain.com/llms.txt. Anda sepatutnya melihat teks biasa, bukan halaman web atau ralat."
  - title: "Klik setiap pautan"
    body: "Setiap pautan sepatutnya membuka halaman yang betul dengan respons biasa, bukan rantaian ubah hala atau halaman log masuk."
  - title: "Bandingkan dengan laman web anda"
    body: "Semak bahawa harga, waktu operasi dan alamat sepadan dengan halaman yang sedang disiarkan, dan gunakan penyemak untuk mengesahkan fail itu ditemui."
---
::

## Keutamaan: apa yang perlu dibuat sebelum llms.txt

1. Pastikan perangkak carian AI boleh mencapai halaman anda ([panduan](/learn/ai-crawlers-robots-txt)).
2. Letakkan fakta utama anda dalam teks yang jelas pada halaman anda.
3. Tambah [penanda schema](/learn/schema-markup-guide).
4. Dapatkan sebutan yang konsisten di laman lain yang dipercayai.
5. Kemudian barulah tambah llms.txt.

## Langkah seterusnya

Cipta fail itu dengan [penjana percuma](/tools/llms-txt-generator), muat naiknya, dan sahkan ia dibuka dengan [penyemak perangkak AI](/tools/robots-checker), yang juga memberitahu anda sama ada llms.txt ditemui. llms.txt hanyalah satu bahagian kecil: [semakan laman web percuma](/free-check) menunjukkan semua yang ditemui oleh Google dan pembantu AI di laman web anda.
