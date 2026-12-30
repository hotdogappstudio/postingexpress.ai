---
title: "Kami menyemak 100 kedai Shopify bertanda Hong Kong untuk kesediaan carian AI"
description: "Kajian rintis asli: 100 kedai dalam talian Shopify daripada direktori awam Hong Kong disemak untuk OAI-SearchBot, GPTBot, llms.txt dan skema laman utama, berserta kaedah kajian dan batasan yang dinyatakan dengan jujur."
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Dalam kajian rintis 100 kedai ini, 0% menyekat OAI-SearchBot (carian ChatGPT) dalam robots.txt."
  - "3% menyekat GPTBot; 4% tiada llms.txt; 7% tiada skema yang dapat dikesan pada laman utama."
  - "Tetapan lalai platform Shopify kini menyediakan Agent Instructions di /llms.txt untuk banyak kedai yang lebih besar."
  - "Akses teknikal perangkak tidak sama dengan disyorkan: anda masih perlu mengukur sebutan AI secara berasingan."
faq:
  - q: "Adakah menyekat GPTBot menyembunyikan kedai daripada carian ChatGPT?"
    a: "Tidak dengan sendirinya. OpenAI mendokumenkan OAI-SearchBot untuk carian ChatGPT dan GPTBot untuk latihan. Dalam kajian rintis ini, kami hanya menganggap sekatan OAI-SearchBot sebagai “sukar muncul dalam carian ChatGPT”."
  - q: "Adakah 100 kedai sudah memadai?"
    a: "Ini sumber primer peringkat rintis, bukan banci. Kami menyatakan rangka persampelan (senarai StoreDetector bertanda Hong Kong) dan bahawa sebahagian calon tidak dapat dibaca kerana had kadar permintaan."
  - q: "Adakah anda menggunakan AI berbayar untuk menilai kedai?"
    a: "Tidak. Kerja kelompok itu hanya memuat turun laman utama, robots.txt dan llms.txt, iaitu semakan percuma yang sama jenis dengan alat awam kami."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "Lihat sama ada robots.txt anda membenarkan GPTBot, OAI-SearchBot dan perangkak AI yang lain."
  button: "Buka penyemak robots.txt percuma"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "755d1d549fde9e62"
translatedFromCard: "2b1a7fdb7057788a"
---

Kami menjalankan **semakan teknikal rintis** ke atas 100 kedai dalam talian Shopify yang aktif dan bertanda Hong Kong dalam sebuah direktori kedai awam. Soalannya mudah: berapa banyak yang kelihatan “tidak kelihatan” kepada ChatGPT berdasarkan tiga isyarat yang sudah diukur oleh pengimbas kami, iaitu peraturan perangkak dalam robots.txt, fail `llms.txt`, dan penanda skema pada laman utama.

Jawapan ringkasnya bukan tajuk berita yang menakutkan. **Tiada satu pun daripada 100 kedai menyekat OAI-SearchBot**, iaitu perangkak yang didokumenkan oleh OpenAI untuk carian ChatGPT. Beberapa kedai masih menyekat GPTBot (latihan), beberapa tiada skema laman utama, dan beberapa tiada `llms.txt`. Kebanyakan sampel sudah membenarkan perangkak berkaitan ChatGPT dan menyediakan data berstruktur.

Ini kajian rintis, bukan banci semua kedai Shopify di Asia. Angka di bawah hanya datang daripada kedai yang dapat kami baca sepenuhnya.

::stat-row
---
items:
  - value: "0%"
    label: "Bahagian kajian rintis 100 kedai yang menyekat OAI-SearchBot (carian ChatGPT) dalam robots.txt."
    source: "Kajian rintis kesediaan AI SEOExpress.ai, Disember 2026 (n=100 kedai Shopify)"
  - value: "3%"
    label: "Bahagian yang menyekat GPTBot (perangkak latihan OpenAI)."
    source: "Kajian rintis kesediaan AI SEOExpress.ai, Disember 2026 (n=100)"
  - value: "7%"
    label: "Bahagian tanpa penanda skema yang dapat dikesan pada laman utama."
    source: "Kajian rintis kesediaan AI SEOExpress.ai, Disember 2026 (n=100)"
---
::

## Apa yang kami ukur

Kami menggunakan semula semakan percuma berasaskan HTTP sahaja yang sama di sebalik alat awam dan imbasan sebelum pendaftaran kami, tanpa panggilan AI berbayar dan tanpa laporan GEO penuh untuk pelanggan.

| Isyarat | Cara kami membacanya | Mengapa penting |
|---|---|---|
| **OAI-SearchBot** | Peraturan robots.txt untuk laluan laman utama | Perangkak OpenAI untuk mencari laman yang boleh dipetik dalam carian ChatGPT |
| **GPTBot** | Pembaca robots.txt yang sama | Pengumpulan data latihan dan model, keputusan yang berasingan daripada carian |
| **ChatGPT-User** | Pembaca robots.txt yang sama | Mengambil halaman apabila seseorang meminta ChatGPT membukanya |
| **llms.txt** | GET `/llms.txt`; dikira ada jika kandungannya bukan HTML dan melebihi 20 aksara | Peta teks biasa yang dibaca oleh sesetengah ejen; bukan semua penyedia utama telah mengesahkan penggunaannya |
| **Skema** | JSON-LD `@type` dan microdata `itemtype` pada laman utama | Membantu mesin memahami perniagaan, produk dan soalan lazim |

Dalam kajian ini, “sukar muncul dalam carian ChatGPT” bermaksud **OAI-SearchBot disekat**. Menyekat GPTBot sahaja tidak dianggap tidak kelihatan dalam carian ChatGPT. Ini selaras dengan pemisahan yang didokumenkan OpenAI antara perangkak latihan dan perangkak carian, serta tip yang sudah kami paparkan dalam produk.

## Cara kami membina sampel

1. Mengambil domain calon daripada [senarai Shopify Hong Kong StoreDetector](https://storedetector.com/shopify-stores/hong-kong) yang terbuka kepada umum (jadual mengikut kedudukan trafik pada pertengahan Disember 2026).
2. Menyemak setiap calon dengan skrip kelompok kami (`scripts/benchmark-ai-readiness.mjs`): laman utama, robots.txt, llms.txt, pengesanan Shopify dan jenis skema.
3. Menyimpan kedai yang disahkan sebagai **Shopify** oleh pengesan platform dan laman utamanya boleh dibaca.
4. Menetapkan **100** kedai pertama yang disahkan Shopify, mengikut susunan calon, sebagai sampel rintis.

Tanda negara datang daripada direktori, bukan kami yang meneka pasaran daripada TLD. Sesetengah jenama dalam senarai itu menjual ke peringkat antarabangsa; anggap “bertanda Hong Kong” sebagai rangka persampelan, bukan bukti bahawa setiap peniaga hanya kedai tempatan.

::callout{type="warning" title="Batasan kajian rintis"}
Kami tidak dapat memasukkan semua calon: sesetengah hos mengehadkan kadar atau mencabar pengambilan automatik (HTTP 429). Kajian rintis ini ialah 100 kedai Shopify pertama yang dapat kami baca sepenuhnya, bukan cabutan rawak daripada lebih 12,000 kedai bertanda Hong Kong dalam indeks itu. Keputusan mungkin condong kepada kedai yang melayan perangkak yang sopan.
::

## Keputusan

### Perangkak ChatGPT

| Bot | Dibenarkan | Disekat |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

Jadi dalam sampel yang boleh dibaca ini, **akses carian ChatGPT hampir tidak pernah dimatikan dalam robots.txt**. Jurang yang tinggal berada di tempat lain: kualiti kandungan, petikan, dan sama ada pembantu AI benar-benar menyebut jenama itu apabila orang bertanya. Itulah yang diukur oleh imbasan keterlihatan AI penuh, bukan kajian rintis teknikal ini.

### llms.txt

| Ada | Tiada |
|---|---|
| 96 (96%) | 4 (4%) |

Semakan rambang menunjukkan banyak fail ialah “**Agent Instructions**” gaya Shopify untuk ejen membeli-belah (Shop skill / UCP), bukan llms.txt jenama yang ditulis sendiri. Mengikut definisi kami, itu tetap respons `/llms.txt` yang sebenar. Ini juga bermakna tetapan lalai platform kini melakukan banyak kerja yang dahulunya sering dilangkau oleh peniaga kecil.

Bukan semua penyedia AI utama telah mengesahkan bahawa mereka menggunakan llms.txt semasa menjawab soalan. Anggap fail yang tiada sebagai pembaikan yang murah, bukan bukti bahawa anda tidak kelihatan.

### Skema laman utama

| Sebarang jenis skema ditemui | Tiada ditemui |
|---|---|
| 93 (93%) | 7 (7%) |

Kebanyakan kedai dalam talian sudah memaparkan sekurang-kurangnya JSON-LD Organization (atau yang serupa). Golongan kecil tanpa skema laman utama ialah kelemahan teknikal yang lebih jelas dalam kajian rintis ini.

### Gabungan “lemah dalam ketiga-tiganya”

**0 daripada 100** kedai menyekat OAI-SearchBot **dan** tiada llms.txt **dan** tiada skema. Gabungan yang menakutkan itu hampir tidak muncul dalam sampel ini.

::bar-chart
---
title: "Bahagian kajian rintis 100 kedai dengan setiap jurang"
unit: "%"
max: 100
items:
  - label: "Menyekat OAI-SearchBot"
    value: 0
  - label: "Menyekat GPTBot"
    value: 3
  - label: "Tiada llms.txt"
    value: 4
  - label: "Tiada skema laman utama"
    value: 7
source: "Kajian rintis kesediaan AI SEOExpress.ai, Disember 2026 (n=100 kedai Shopify)"
---
::

## Maksudnya bagi peniaga Shopify

1. **Jangan anggap robots.txt ialah masalah utama anda dengan ChatGPT.** Dalam kajian rintis ini, ia jarang menjadi punca. Tetap sahkan dengan penyemak kerana tetapan lalai dan aplikasi boleh berubah.
2. **Semak GPTBot secara berasingan** jika anda mahu menolak penggunaan untuk latihan. Tiga kedai menyekatnya sambil membiarkan perangkak carian terbuka.
3. **Sahkan skema pada laman utama yang sebenar**, bukan hanya pada skrin tetapan aplikasi. Tujuh kedai tiada skema yang dapat kami kesan.
4. **llms.txt kini meluas pada kedai Shopify yang lebih besar**, selalunya melalui fail ejen platform. Jika anda tiada, jana satu; jika fail anda terlalu umum, anda masih boleh memperbaiki ringkasan dan pautannya.
5. **Kesediaan teknikal ≠ cadangan.** Membenarkan perangkak dan menyediakan skema tidak menjamin ChatGPT akan menyebut nama anda. Ukur sebutan dengan senarai gesaan yang tetap atau imbasan keterlihatan.

## Cara menyemak kedai anda sendiri

- [Penyemak robots.txt untuk perangkak AI](/tools/robots-checker): GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot dan banyak lagi
- [Penjana llms.txt](/tools/llms-txt-generator)
- [Penjana penanda skema](/tools/schema-generator)
- Bacaan latar: [perangkak AI yang patut dibenarkan](/learn/ai-crawlers-robots-txt), [penjelasan llms.txt](/learn/llms-txt-explained), [panduan penanda skema](/learn/schema-markup-guide)

## Nota kaedah kajian

- **Tarikh rangkak:** 16–17 Disember 2026 (UTC).
- **Pembaca:** logik robots.txt yang sama seperti penyemak percuma kami (peraturan kumpulan dan padanan terpanjang gaya RFC); pengesanan Shopify daripada HTML dan pengepala laman utama (serta DNS apabila perlu); skema daripada JSON-LD dan microdata laman utama.
- **Tiada OpenRouter dan tiada rangkak seluruh laman** untuk kajian ini: hanya isyarat peringkat laman utama.
- **Kebolehulangan:** metrik agregat dibekukan dalam `research/ai-readiness-2026/summary.json` dalam repositori produk. Kami tidak menerbitkan senarai bakal pelanggan atau e-mel.

Kami bercadang membesarkan sampel ke arah ~500 kedai dengan skrip yang sama dan menerbitkan kemas kini jika campuran jurang berubah.

## Kesimpulan

Untuk wartawan dan pengendali yang mencari sumber primer: **dalam kalangan 100 kedai Shopify bertanda Hong Kong yang boleh dibaca dan kami semak pada Disember 2026, 0% menyekat perangkak carian ChatGPT, 3% menyekat GPTBot, 4% tiada llms.txt, dan 7% tiada skema laman utama.** Cerita yang menarik bukan sangat “semua orang tidak kelihatan”, tetapi lebih kepada “tahap asas di Shopify semakin meningkat, jadi pembeza beralih kepada kandungan, petikan dan sebutan AI yang diukur.”
