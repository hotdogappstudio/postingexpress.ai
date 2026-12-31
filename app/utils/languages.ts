import { defaultArticleLanguage } from '../../shared/utils/articleLanguage'
import { phrase } from '../../shared/utils/phrases'

export interface Language {
  code: string
  native: string
  english: string
  /** The sample post of the Languages page, in the language itself. */
  post: string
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
// `native` and the sample post are in the language itself and are never translated.
//
// The sample post is the same one in every language (the flower shop of the home page), so a visitor who switches between
// the languages sees one idea written ten ways. It adds no fact of its own. To change it, change all ten.
export const languages: Language[] = [
  { code: 'en', native: 'English', english: phrase('English'), post: 'Order before noon, get it today 💐 Send someone you love a bouquet, and make their day.' },
  { code: 'zh-CN', native: '简体中文', english: phrase('Simplified Chinese'), post: '中午前下单，当天就能收到💐 今天就给在乎的人送上一束花吧。' },
  { code: 'zh-TW', native: '繁體中文', english: phrase('Traditional Chinese'), post: '中午前下單，當天送到💐 今天就給重要的人一個小驚喜。' },
  { code: 'ja', native: '日本語', english: phrase('Japanese'), post: '正午までのご注文で、当日お届け💐 大切な人へ、今日のうちに花束を。' },
  { code: 'ko', native: '한국어', english: phrase('Korean'), post: '낮 12시 전에 주문하면 당일 도착💐 오늘, 소중한 사람에게 꽃을 선물하세요.' },
  { code: 'th', native: 'ภาษาไทย', english: phrase('Thai'), post: 'สั่งก่อนเที่ยง รับช่อดอกไม้ได้ภายในวันเดียวกัน 💐 ส่งความสุขให้คนที่คุณรักวันนี้เลย' },
  { code: 'vi', native: 'Tiếng Việt', english: phrase('Vietnamese'), post: 'Đặt hoa trước 12 giờ trưa, nhận ngay trong ngày 💐 Gửi chút bất ngờ cho người thương nhé!' },
  { code: 'id', native: 'Bahasa Indonesia', english: phrase('Indonesian'), post: 'Pesan sebelum jam 12 siang, buketnya sampai hari ini juga 💐 Yuk, beri kejutan kecil untuk orang tersayang!' },
  { code: 'ms', native: 'Bahasa Melayu', english: phrase('Malay'), post: 'Tempah sebelum tengah hari, terima jambangan pada hari yang sama 💐 Jom beri kejutan kecil kepada yang tersayang!' },
  { code: 'tl', native: 'Filipino', english: phrase('Filipino'), post: 'Mag-order bago magtanghali, matatanggap ang bouquet sa araw ding iyon 💐 Sorpresahin ang mahal mo ngayon!' }
]
