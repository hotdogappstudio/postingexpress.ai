---
title: "Các lần chặn bot AI có giống mẫu bảo mật copy-paste không?"
description: "Trong 44 trang chặn AI, 75% khớp các mẫu robots.txt kiểu template."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "75% trang chặn AI trông như template (n=44)."
  - "27.3% chặn chung GPTBot và Google-Extended."
  - "20.5% trang chặn cũng chặn OAI-SearchBot."
  - "Hãy kiểm toán lại robots.txt sau preset CDN hoặc bảo mật."
faq:
  - q: "Các bạn có đang buộc tội Cloudflare hoặc một plugin không?"
    a: "Không. Chúng tôi báo cáo các mẫu gom nhóm trong tệp robots.txt công khai. Người vận hành nên tự xác minh preset của mình."
  - q: "Điều gì được tính là kiểu template?"
    a: "Đặt tên nhiều user-agent AI, chặn chung GPTBot với Google-Extended, hoặc gói nhiều bot huấn luyện — quy tắc heuristic được ghi trong tóm tắt nghiên cứu."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "Xem một template đang chặn tìm kiếm ChatGPT hay chỉ huấn luyện."
  button: "Mở công cụ kiểm tra robots.txt miễn phí"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "87c3bfb815f934e2"
translatedFromCard: "ed1cca40a597ea60"
---

Khi một trang chặn trình thu thập AI, đó là chính sách cân nhắc — hay một **template bảo mật / CDN copy-paste**? Trong các trang chặn ít nhất một trình thu thập AI mà chúng tôi theo dõi, chúng tôi tìm các mẫu kiểu template: nhiều user-agent AI được đặt tên, GPTBot bị chặn chung với Google-Extended, và các gói nhiều bot huấn luyện.

::stat-row
---
items:
  - value: "75%"
    label: "Tỷ lệ trang chặn AI có robots.txt trông như template theo quy tắc của chúng tôi."
    source: "Đợt thí điểm template chặn bot AI của SEOExpress.ai, tháng 12 năm 2026 (n=44)"
  - value: "27.3%"
    label: "Tỷ lệ chặn chung GPTBot và Google-Extended."
    source: "Đợt thí điểm template chặn bot AI của SEOExpress.ai, tháng 12 năm 2026 (n=44)"
  - value: "20.5%"
    label: "Tỷ lệ các trang chặn này cũng chặn OAI-SearchBot (tìm kiếm ChatGPT)."
    source: "Đợt thí điểm template chặn bot AI của SEOExpress.ai, tháng 12 năm 2026 (n=44)"
---
::

## Trong các trang chặn ≥1 trình thu thập AI (n=44)

| Mẫu hình | Tỷ lệ |
|---|---:|
| Trông như template | 75% |
| Chặn chung GPTBot + Google-Extended | 27.3% |
| Chặn ≥3 bot hướng huấn luyện cùng lúc | 56.8% |
| Đặt tên rõ ≥4 user-agent AI | 75% |
| Cũng chặn OAI-SearchBot | 20.5% |
| Chặn GPTBot nhưng cho phép OAI-SearchBot | 36.4% |

Bối cảnh pool: **44** trang chặn trên **544** trang đang sống trong đợt thu thập.

::bar-chart
---
title: "Các mẫu kiểu template trong nhóm chặn AI"
unit: "%"
max: 100
items:
  - label: "Trông như template"
    value: 75
  - label: "GPTBot + Google-Extended"
    value: 27.3
  - label: "Cũng chặn OAI-SearchBot"
    value: 20.5
source: "Đợt thí điểm template chặn bot AI của SEOExpress.ai, tháng 12 năm 2026 (n=44)"
---
::

## Điều này có ý nghĩa gì

1. **Nếu bạn dùng preset WAF / “chặn bot AI”, hãy đọc lại danh sách** — token tìm kiếm và huấn luyện khác nhau.
2. **Chặn chung GPTBot và Google-Extended là gói phổ biến**, không phải bằng chứng bạn cố ý cả hai.
3. **Giữ OAI-SearchBot được phép trong khi chặn bot huấn luyện** là lập trường nhất quán với nhiều cửa hàng.
4. **Xác minh bằng công cụ kiểm tra** sau mỗi thay đổi CDN hoặc plugin bảo mật.

## Kiểm tra trang của bạn

- [Công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker)
- Hướng dẫn: [trình thu thập dữ liệu AI và robots.txt](/learn/ai-crawlers-robots-txt)

## Ghi chú về phương pháp

- Heuristic template dựa trên quy tắc (tác tử AI được đặt tên, chặn chung, gói nhiều bot huấn luyện) — không phải nhận diện nhà cung cấp.
- Chúng tôi không khẳng định một CDN cụ thể gây ra tệp; chúng tôi báo cáo các mẫu gom nhóm trong robots.txt.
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

Các chỉ số tổng hợp của nghiên cứu này được cố định trong `research/benchmarks-2026/studies/ai-bot-block-templates/summary.json` trong kho mã của sản phẩm. Pool thu thập chung nằm tại `research/benchmarks-2026/pool/results.jsonl`. Chúng tôi không công bố danh sách khách hàng tiềm năng hay email. Khi trích dẫn một con số, hãy nêu tên nghiên cứu, tháng (tháng 12 năm 2026), và **n** in cạnh con số đó.

Các công cụ miễn phí liên quan trên SEOExpress.ai: [công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker), [công cụ tạo llms.txt](/tools/llms-txt-generator), và [công cụ tạo schema markup](/tools/schema-generator). Các hướng dẫn Learn liên quan gồm [trình thu thập dữ liệu AI và robots.txt](/learn/ai-crawlers-robots-txt), [giải thích về llms.txt](/learn/llms-txt-explained), và [schema markup](/learn/schema-markup-guide).

## Kết luận

Trong **44** trang đã chặn một trình thu thập AI, **75%** khớp quy tắc kiểu template của chúng tôi. Nếu gói bảo mật của bạn đã âm thầm chặn tìm kiếm ChatGPT, đợt thí điểm này là lý do có thể trích dẫn để kiểm toán robots.txt thay vì giả định ý định.
