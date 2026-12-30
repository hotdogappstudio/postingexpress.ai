---
title: "Mức sẵn sàng schema trên trang chủ theo ngành dọc"
description: "Đợt thí điểm 138 trang beauty, fashion, electronics, food và B2B về schema Organization, Product và FAQ."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Năm ngành dọc, 138 trang đọc được."
  - "Tỷ lệ không có schema khác nhau theo ngành — xem bảng kết quả."
  - "FAQPage trên trang chủ vẫn ít gặp trong nhiều mẫu."
  - "Hãy xác minh JSON-LD trong HTML đang sống, không chỉ trong màn hình ứng dụng."
faq:
  - q: "Các bạn có thu thập mọi trang sản phẩm không?"
    a: "Không. Đợt thí điểm này chỉ xét schema ở cấp trang chủ."
  - q: "Thiếu schema Product trên trang chủ có phải thất bại không?"
    a: "Không phải lúc nào cũng vậy. Nhiều thương hiệu đặt markup Product trên URL sản phẩm. Organization trên trang chủ mới là thiếu sót cơ sở rõ hơn."
related: ["schema-markup-guide", "eeat-explained", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Tạo JSON-LD cho loại doanh nghiệp của bạn."
  button: "Mở công cụ tạo schema miễn phí"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "9835b1fe3f10c5bf"
translatedFromCard: "28374d7d680fcea6"
---

Chúng tôi đã kiểm tra dữ liệu có cấu trúc trên trang chủ cho năm ngành — **beauty, fashion, electronics, food và B2B** — tìm bất kỳ schema nào, Organization/LocalBusiness, Product và FAQPage.

::stat-row
---
items:
  - value: "138"
    label: "Số trang trên năm mẫu ngành dọc trong đợt thí điểm này."
    source: "Đợt thí điểm schema theo ngành của SEOExpress.ai, tháng 12 năm 2026"
  - value: "5"
    label: "Số ngành được so sánh bằng cùng các bước kiểm tra schema trang chủ."
    source: "Đợt thí điểm schema theo ngành của SEOExpress.ai, tháng 12 năm 2026"
  - value: "13.6%"
    label: "Tỷ lệ không có schema ở hàng ngành đầu (xem bảng đầy đủ)."
    source: "Đợt thí điểm schema theo ngành của SEOExpress.ai, tháng 12 năm 2026"
---
::

## Kết quả theo ngành

| Ngành | n | Không có schema | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
| beauty | 22 | 13.6% | 77.3% | 9.1% | 0% |
| fashion | 17 | 11.8% | 64.7% | 5.9% | 0% |
| electronics | 28 | 32.1% | 53.6% | 3.6% | 0% |
| food | 21 | 42.9% | 38.1% | 9.5% | 4.8% |
| b2b | 50 | 22% | 66% | 6% | 18% |

\*Cột Organization gồm các khớp kiểu LocalBusiness.

::bar-chart
---
title: "Tỷ lệ không có schema trên trang chủ"
unit: "%"
max: 100
items:
  - label: "beauty"
    value: 13.6
  - label: "fashion"
    value: 11.8
  - label: "electronics"
    value: 32.1
  - label: "food"
    value: 42.9
  - label: "b2b"
    value: 22
source: "Đợt thí điểm schema theo ngành của SEOExpress.ai, tháng 12 năm 2026"
---
::

## Điều này có ý nghĩa gì

1. **Blog ngành có thể trích dẫn cột không có schema** khi nói “X% thương hiệu Y không đưa JSON-LD lên trang chủ.”
2. **Schema Product trên trang chủ không bắt buộc** với mọi doanh nghiệp — nhưng độ rõ Organization thường là cần thiết.
3. **FAQPage trên trang chủ vẫn ít gặp** trong nhiều mẫu; hãy đặt FAQ ở nơi có câu hỏi.
4. **Tạo markup, rồi xác minh trong HTML đang sống.**

## Công cụ

- [Công cụ tạo schema markup](/tools/schema-generator)
- Hướng dẫn: [hướng dẫn schema markup](/learn/schema-markup-guide)

## Ghi chú về phương pháp

- Chỉ JSON-LD và microdata trên trang chủ (không phải mọi URL sản phẩm).
- Nhãn ngành đến từ danh sách chọn lọc của chúng tôi trong pool thu thập.
- Chỉ các trang đọc được; n thay đổi khi ít ứng viên trả lời hơn.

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

Các chỉ số tổng hợp của nghiên cứu này được cố định trong `research/benchmarks-2026/studies/schema-readiness-by-vertical/summary.json` trong kho mã của sản phẩm. Pool thu thập chung nằm tại `research/benchmarks-2026/pool/results.jsonl`. Chúng tôi không công bố danh sách khách hàng tiềm năng hay email. Khi trích dẫn một con số, hãy nêu tên nghiên cứu, tháng (tháng 12 năm 2026), và **n** in cạnh con số đó.

Các công cụ miễn phí liên quan trên SEOExpress.ai: [công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker), [công cụ tạo llms.txt](/tools/llms-txt-generator), và [công cụ tạo schema markup](/tools/schema-generator). Các hướng dẫn Learn liên quan gồm [trình thu thập dữ liệu AI và robots.txt](/learn/ai-crawlers-robots-txt), [giải thích về llms.txt](/learn/llms-txt-explained), và [schema markup](/learn/schema-markup-guide).

## Kết luận

Trên **138** trang, mức áp dụng schema trang chủ vẫn khác nhau theo ngành. Hãy dùng bảng như đợt thí điểm có thể trích dẫn, không như tuyên bố về mọi thương hiệu trong từng ngành.
