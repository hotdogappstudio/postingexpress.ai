---
title: "Mức áp dụng schema FAQ và HowTo trên blog WordPress và Shopify"
description: "Đợt thí điểm: FAQPage trên blog phát hiện được — WordPress 1.9% (n=52), Shopify 0.7% (n=150)."
level: intermediate
topic: content
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "FAQ WordPress trên URL blog: 1.9% (n=52)."
  - "FAQ Shopify trên URL blog: 0.7% (n=150)."
  - "FAQ/HowTo trên trang chủ vẫn ít gặp."
  - "Chỉ đánh dấu FAQ và hướng dẫn thực sự có trên trang."
faq:
  - q: "Nếu trang không có blog thì sao?"
    a: "Chúng tôi vẫn tính trang đó vào n. Blog Found sẽ thấp hơn; tỷ lệ schema blog tính trên toàn mẫu nền tảng."
  - q: "Schema FAQ có bảo đảm AI Overviews không?"
    a: "Không. Nó có thể giúp máy hiểu nội dung hỏi-đáp; việc được trích dẫn còn phụ thuộc nhiều yếu tố khác."
related: ["schema-markup-guide", "query-fan-out-ai-overviews", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Thêm JSON-LD FAQ hoặc HowTo ở nơi phù hợp với trang của bạn."
  button: "Mở công cụ tạo schema miễn phí"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "a3ea22a096c6070c"
translatedFromCard: "2f9640902a5f2344"
---

Markup FAQPage và HowTo thường được nhắc trong danh sách kiểm tra “sẵn sàng AI Overview.” Chúng tôi tìm các loại đó trên **trang chủ** và trên một **URL blog phát hiện được** cho mẫu WordPress và Shopify.

::stat-row
---
items:
  - value: "1.9%"
    label: "Trang WordPress có FAQPage trên URL blog phát hiện được."
    source: "Đợt thí điểm schema FAQ/HowTo của SEOExpress.ai, tháng 12 năm 2026 (n=52 WordPress)"
  - value: "0.7%"
    label: "Trang Shopify có FAQPage trên URL blog phát hiện được."
    source: "Đợt thí điểm schema FAQ/HowTo của SEOExpress.ai, tháng 12 năm 2026 (n=150 Shopify)"
  - value: "17.3%"
    label: "Trang WordPress có Article/BlogPosting trên URL blog phát hiện được."
    source: "Đợt thí điểm schema FAQ/HowTo của SEOExpress.ai, tháng 12 năm 2026 (n=52)"
---
::

## WordPress (n=52)

| Tín hiệu | Tỷ lệ |
|---|---:|
| Tìm thấy URL blog | 88.5% |
| FAQPage trên trang chủ | 13.5% |
| HowTo trên trang chủ | 0% |
| FAQPage trên URL blog | 1.9% |
| HowTo trên URL blog | 1.9% |
| Article/BlogPosting trên URL blog | 17.3% |

## Shopify (n=150)

| Tín hiệu | Tỷ lệ |
|---|---:|
| Tìm thấy URL blog | 90.7% |
| FAQPage trên trang chủ | 3.3% |
| HowTo trên trang chủ | 0.7% |
| FAQPage trên URL blog | 0.7% |
| HowTo trên URL blog | 0% |
| Article/BlogPosting trên URL blog | 17.3% |

::bar-chart
---
title: "FAQPage trên URL blog phát hiện được"
unit: "%"
max: 100
items:
  - label: "WordPress"
    value: 1.9
  - label: "Shopify"
    value: 0.7
source: "Đợt thí điểm schema FAQ/HowTo của SEOExpress.ai, tháng 12 năm 2026"
---
::

## Điều này có ý nghĩa gì

1. **Markup FAQ trên trang chủ còn hiếm** — hãy đặt schema FAQ trên các trang thực sự trả lời câu hỏi.
2. **Schema Article trên blog phổ biến hơn FAQ/HowTo** trong nhiều mẫu.
3. **Đừng bịa markup HowTo** khi không có nội dung từng bước.
4. **Dữ liệu có cấu trúc hỗ trợ độ rõ ràng**; nó không bảo đảm trích dẫn AI Overview.

## Công cụ

- [Công cụ tạo schema markup](/tools/schema-generator)
- Hướng dẫn: [schema markup](/learn/schema-markup-guide), [query fan-out](/learn/query-fan-out-ai-overviews)

## Ghi chú về phương pháp

- Đầu dò blog thử các đường dẫn phổ biến (`/blog`, `/blogs/news`, …) và một vài liên kết trên trang chủ.
- Nếu không có URL blog trả lời, các chỉ số schema blog của trang đó giữ ở không.
- Không dùng OpenRouter.

## Cách đọc đợt thí điểm này

Hãy coi mỗi phần trăm là ảnh chụp của **các trang web mà chúng tôi đọc được đầy đủ**, không phải tổng điều tra toàn internet. Các máy chủ giới hạn tần suất, yêu cầu xác minh hoặc từ chối các lượt tải tự động không bao giờ vào mẫu số. Thiên lệch đó thường nghiêng về những trang đã phản hồi trình thu thập lịch sự — hữu ích cho người vận hành muốn một đường cơ sở kỹ thuật công bằng, và thiếu trung thực nếu ai đó giả vờ các số này mô tả mọi cửa hàng trong một thị trường.

Khi hai nền tảng hoặc thị trường đứng cạnh nhau, hãy so sánh **cùng một tín hiệu** (ví dụ tỷ lệ chặn GPTBot) thay vì trộn quy tắc trình thu thập với ý kiến về chất lượng nội dung. Chuỗi nghiên cứu này cố ý ở lại lớp HTTP mà các công cụ miễn phí của chúng tôi đã hiển thị: kết luận robots.txt, sự hiện diện và các lớp chất lượng đơn giản của `llms.txt`, các loại schema trên trang chủ (và đôi khi blog), khai báo sitemap, và thuộc tính ngôn ngữ. Chúng tôi không hỏi các mô hình trả phí liệu một thương hiệu có “xứng đáng” được trích dẫn hay không.

Nếu một cột có **n** rất nhỏ, hãy nói rõ khi bạn trích dẫn. Một ô Wix hoặc nhà xuất bản mang tính định hướng vẫn đáng công bố với quy mô mẫu trung thực; không đáng biến thành tuyên bố lan truyền về cả một nền tảng.

## Vì sao các tín hiệu này vẫn quan trọng với GEO

Tối ưu hóa công cụ tạo sinh không chỉ là danh sách câu hỏi và việc nhắc tên thương hiệu. Các trợ lý duyệt web hoặc truy xuất vẫn phải **tải** một trang, phân tích cấu trúc và quyết định doanh nghiệp có rõ ràng hay không. Một quy tắc robots.txt có thể âm thầm loại bạn khỏi trình thu thập hướng tìm kiếm trong khi vẫn để mở trình thu thập huấn luyện — hoặc ngược lại. Thiếu schema Organization sẽ không chặn việc thu thập, nhưng nó bỏ đi một nhãn dễ đọc cho máy về bạn là ai. Một tệp `llms.txt` trống hoặc mẫu sẵn sẽ không tự làm tụt thứ hạng; nó vẫn là chỗ rẻ để chỉ các tác tử tới các trang bạn quan tâm.

Không sửa chữa nào trong số này thay thế mức hiển thị AI được đo lường (câu hỏi cố định, việc đối thủ được nhắc đến, theo dõi trích dẫn). Chúng loại bỏ các lỗi tự gây ra. Các nghiên cứu trong chuỗi này tồn tại để nhà báo, agency và người vận hành có thể trích dẫn một **nguồn sơ cấp** thay vì tái chế giai thoại.

## Những gì chúng tôi không đo

- Thu thập toàn bộ trang web, nội dung chỉ hiện sau khi chạy JavaScript, hoặc các trang yêu cầu đăng nhập
- Liệu ChatGPT, Claude, Perplexity hay Google AI Overviews có thực sự nhắc tên một thương hiệu hay không
- Chất lượng nội dung, tường thuật E-E-A-T, hoặc hồ sơ backlink
- Quảng cáo trả phí, hiện diện trên cửa hàng ứng dụng, hoặc danh sách trên sàn thương mại
- Dấu vân tay chính xác của nhà cung cấp CDN hoặc WAF (chúng tôi chỉ mô tả sự gom nhóm trong robots.txt)

Nếu bạn cần dữ liệu về việc được nhắc đến, hãy chạy một lượt quét mức hiển thị hoặc một bộ câu hỏi cố định. Nếu bạn cần hỗ trợ nội dung trên trang, đó là một công việc sản phẩm khác với đợt thí điểm HTTP này.

## Danh sách kiểm tra thực tế sau khi đọc các con số

1. Mở `/robots.txt` đang sống của bạn và xác nhận GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot và Google-Extended khớp với ý định của bạn.
2. Tự tải `/llms.txt`. Nếu thiếu, hãy tạo một tệp. Nếu đó là stub tác tử chung chung, hãy thêm tóm tắt thật và các URL quan trọng của bạn.
3. Xem mã nguồn trang chủ để tìm JSON-LD. Xác nhận ít nhất Organization (hoặc LocalBusiness); chỉ thêm Product/FAQ/HowTo khi nội dung trang hỗ trợ chúng.
4. Xác nhận mọi dòng `Sitemap:` trả về HTTP 200 trên đúng host bạn khai báo.
5. Đặt `html lang` một cách có chủ đích. Chỉ thêm hreflang khi bạn thực sự có các biến thể ngôn ngữ/địa phương.
6. Kiểm tra lại sau mỗi plugin bảo mật, preset “AI bot” của CDN, hoặc thay đổi theme — đó là lúc các khối mẫu thường xuất hiện.

## Khả năng tái lập và cách trích dẫn

Các chỉ số tổng hợp của nghiên cứu này được cố định trong `research/benchmarks-2026/studies/faq-howto-schema-adoption/summary.json` trong kho mã của sản phẩm. Pool thu thập chung nằm tại `research/benchmarks-2026/pool/results.jsonl`. Chúng tôi không công bố danh sách khách hàng tiềm năng hay email. Khi trích dẫn một con số, hãy nêu tên nghiên cứu, tháng (tháng 12 năm 2026), và **n** in cạnh con số đó.

Các công cụ miễn phí liên quan trên SEOExpress.ai: [công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker), [công cụ tạo llms.txt](/tools/llms-txt-generator), và [công cụ tạo schema markup](/tools/schema-generator). Các hướng dẫn Learn liên quan gồm [trình thu thập dữ liệu AI và robots.txt](/learn/ai-crawlers-robots-txt), [giải thích về llms.txt](/learn/llms-txt-explained), và [schema markup](/learn/schema-markup-guide).

## Kết luận

Mức áp dụng FAQ/HowTo trên blog phát hiện được vẫn hạn chế trong đợt thí điểm này (**52** WordPress + **150** Shopify). Hãy trích dẫn bảng theo nền tảng khi bạn lập luận nên đánh dấu hỏi-đáp và hướng dẫn thật — không phải rải schema khắp nơi.
