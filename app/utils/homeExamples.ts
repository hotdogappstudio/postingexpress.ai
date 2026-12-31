/**
 * The sample posts on the home page ("Your one idea turns into many posts"). One list per example, in the order of
 * `showExamples` in shared/pages/home.ts.
 *
 * They are samples of what the product writes, so they stay in their own language whatever language the page is read
 * in, like the sample articles in app/utils/languages.ts. Each says what the idea says and adds no fact of its own (no
 * price, no number of places, no result).
 */
export interface HomeSamplePost {
  network: 'Instagram' | 'Facebook'
  /** The language's own name, and its tag for the browser. */
  language: string
  tag: string
  text: string
}

export const homeSamplePosts: readonly (readonly HomeSamplePost[])[] = [
  // New iced yuzu latte, this week only.
  [
    { network: 'Instagram', language: '日本語', tag: 'ja', text: '今週だけの新メニュー🍋 アイスゆずラテ、はじめました。ひと息つきにいらしてくださいね。 #カフェ巡り' },
    { network: 'Facebook', language: '繁體中文', tag: 'zh-TW', text: '本週限定🍋 冰柚子拿鐵上市了！找個空檔，來店裡坐坐吧。' },
    { network: 'Instagram', language: '한국어', tag: 'ko', text: '이번 주에만 만나요🍋 아이스 유자 라떼가 나왔어요. 잠깐 쉬어 가세요! #카페스타그램' },
    { network: 'Facebook', language: 'ภาษาไทย', tag: 'th', text: 'เมนูใหม่เฉพาะสัปดาห์นี้ 🍋 ลาเต้ยูซุเย็น แวะมาชิมกันนะ' }
  ],
  // Order a bouquet before noon and get it the same day.
  [
    { network: 'Instagram', language: '日本語', tag: 'ja', text: '正午までのご注文で、当日お届け💐 大切な人へ、今日のうちに花束を。 #花のある暮らし' },
    { network: 'Facebook', language: '繁體中文', tag: 'zh-TW', text: '中午前下單，當天送到💐 今天就給重要的人一個小驚喜。' },
    { network: 'Instagram', language: '한국어', tag: 'ko', text: '낮 12시 전에 주문하면 당일 도착💐 오늘, 소중한 사람에게 꽃을 선물하세요. #꽃선물' },
    { network: 'Facebook', language: 'Tiếng Việt', tag: 'vi', text: 'Đặt hoa trước 12 giờ trưa, nhận ngay trong ngày 💐 Gửi chút bất ngờ cho người thương nhé!' }
  ],
  // Free city walk this Saturday at 10 am. Book your place.
  [
    { network: 'Instagram', language: '日本語', tag: 'ja', text: '今週土曜の朝10時、無料の街歩きを開催します🚶 ご予約をお待ちしています。 #街歩き' },
    { network: 'Facebook', language: '繁體中文', tag: 'zh-TW', text: '這週六早上 10 點，免費城市散步🚶 先預約，一起出發吧！' },
    { network: 'Instagram', language: 'Bahasa Indonesia', tag: 'id', text: 'Sabtu ini jam 10 pagi, yuk jalan-jalan keliling kota, gratis! 🚶 Pesan tempatmu sekarang. #jalanjalan' },
    { network: 'Facebook', language: 'ภาษาไทย', tag: 'th', text: 'เสาร์นี้ 10 โมงเช้า ชวนเดินเที่ยวเมืองฟรี 🚶 จองที่ไว้ได้เลย' }
  ]
]
