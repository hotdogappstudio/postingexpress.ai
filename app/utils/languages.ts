import { defaultArticleLanguage } from '../../shared/utils/articleLanguage'
import { phrase } from '../../shared/utils/phrases'

export interface Language {
  code: string
  native: string
  english: string
  hello: string
  title: string
  body: string
}

/** Both article selectors must resolve old saved labels to an option that still exists. */
export function selectedArticleLanguage(setup?: ContentSetup | null): string {
  const name = defaultArticleLanguage({
    brief: setup?.brief?.language || setup?.defaultLanguage,
    profile: setup?.profile?.language, country: setup?.business?.country ?? ''
  })
  return languages.some(l => l.english === name) ? name : 'English'
}

// `english` is the language's name in English: pages show it in the reader's language with tx(l.english). It is also
// the value kept for the language a customer's articles are written in, so the English itself must stay as it is.
// `native`, `hello` and the sample article are in the language itself and are never translated.
//
// The sample article is the same one in every language (ten popular flower shops), so a visitor who switches between
// the languages sees one article written ten ways. It is only an example of tone — pages must label it as a sample
// and must not use the sample title as the page's own H2. It names no city on purpose. To change it, change all ten.
export const languages: Language[] = [
  { code: 'en', native: 'English', english: phrase('English'), hello: 'Hello!', title: 'Where to Buy Beautiful Flowers? 10 Popular Florists to Try', body: 'Want to send flowers to family or a friend today? These 10 florists have lovely designs, fair prices and same-day delivery too!' },
  { code: 'zh-CN', native: '简体中文', english: phrase('Simplified Chinese'), hello: '你好！', title: '哪里买花好看？10家人气花店推荐', body: '想当天送花给家人或朋友？这10家花店款式好看、价格实惠，还能当天送达！' },
  { code: 'zh-TW', native: '繁體中文', english: phrase('Traditional Chinese'), hello: '你好！', title: '哪裡可以選購鮮花？10 家人氣花店推薦', body: '想在今天為親友送上鮮花？這 10 家花店提供多款精美花束，價格合理，並可安排即日送達。' },
  { code: 'ja', native: '日本語', english: phrase('Japanese'), hello: 'こんにちは！', title: 'きれいな花はどこで買う？人気のフラワーショップ10選', body: '家族や友人に、今日中にお花を贈りたい方へ。デザインがすてきで価格も手ごろ、当日配達にも対応している10店をご紹介します。' },
  { code: 'ko', native: '한국어', english: phrase('Korean'), hello: '안녕하세요!', title: '예쁜 꽃, 어디서 살까? 인기 꽃집 10곳 추천', body: '가족이나 친구에게 오늘 바로 꽃을 보내고 싶다면? 디자인도 예쁘고 가격도 합리적인 데다 당일 배송까지 되는 꽃집 10곳을 소개합니다.' },
  { code: 'th', native: 'ภาษาไทย', english: phrase('Thai'), hello: 'สวัสดี!', title: 'ซื้อดอกไม้สวย ๆ ที่ไหนดี? แนะนำ 10 ร้านดอกไม้ยอดนิยม', body: 'อยากส่งดอกไม้ให้คนในครอบครัวหรือเพื่อนภายในวันนี้? 10 ร้านนี้จัดช่อสวย ราคาเป็นมิตร แถมส่งถึงได้ภายในวันเดียว' },
  { code: 'vi', native: 'Tiếng Việt', english: phrase('Vietnamese'), hello: 'Xin chào!', title: 'Mua hoa đẹp ở đâu? 10 tiệm hoa được yêu thích nhất', body: 'Bạn muốn gửi hoa tặng người thân hay bạn bè ngay trong ngày? 10 tiệm hoa này có mẫu đẹp, giá hợp lý và còn giao hàng trong ngày nữa!' },
  { code: 'id', native: 'Bahasa Indonesia', english: phrase('Indonesian'), hello: 'Halo!', title: 'Beli Bunga Cantik di Mana? 10 Toko Bunga Populer Pilihan', body: 'Ingin mengirim bunga untuk keluarga atau teman hari ini juga? Sepuluh toko bunga ini punya rangkaian yang cantik, harga bersahabat, dan bisa kirim di hari yang sama!' },
  { code: 'ms', native: 'Bahasa Melayu', english: phrase('Malay'), hello: 'Hai!', title: 'Di Mana Nak Beli Bunga Cantik? 10 Kedai Bunga Popular', body: 'Nak hantar bunga kepada keluarga atau kawan hari ini juga? 10 kedai bunga ini ada gubahan yang cantik, harga berpatutan, malah boleh hantar pada hari yang sama!' },
  { code: 'tl', native: 'Filipino', english: phrase('Filipino'), hello: 'Kumusta!', title: 'Saan Makakabili ng Magagandang Bulaklak? 10 Sikat na Flower Shop', body: 'Gusto mo bang magpadala ng bulaklak sa pamilya o kaibigan ngayong araw? Magaganda ang disenyo ng 10 flower shop na ito, sulit ang presyo, at may same-day delivery pa!' }
]
