---
title: "Ai chặn trình thu thập AI nhiều hơn: nhà xuất bản hay cửa hàng SMB?"
description: "Đợt thí điểm: 62.9% nhà xuất bản vs 13% cửa hàng SMB chặn ít nhất một trình thu thập AI mà chúng tôi theo dõi."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Tỷ lệ nhà xuất bản chặn bất kỳ AI nào: 62.9% (n=35)."
  - "Tỷ lệ SMB chặn bất kỳ AI nào: 13% (n=100)."
  - "Trình thu thập huấn luyện và tìm kiếm nên được quyết định tách riêng."
  - "Sao chép robots.txt của nhà xuất bản lên cửa hàng có thể là mặc định sai."
faq:
  - q: "Việc nhà xuất bản chặn có “sai” không?"
    a: "Không nhất thiết. Tòa soạn thường có lo ngại về cấp phép và huấn luyện. Cửa hàng SMB thường tối ưu để được khám phá."
  - q: "Các bạn có gồm Googlebot không?"
    a: "Chúng tôi báo cáo Google-Extended riêng. Tổng hợp any-AI tập trung vào các token hướng AI ngoài Googlebot/Bingbot cổ điển."
related: ["ai-crawlers-robots-txt", "which-sources-ai-cites", "measure-ai-visibility"]
cta:
  text: "Kiểm tra quy tắc cho phép và chặn trình thu thập AI của bạn."
  button: "Mở công cụ kiểm tra robots.txt miễn phí"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "fb9a4b659d8279ef"
translatedFromCard: "c18f1c97a4c6600e"
---

Tòa soạn và nhà xuất bản độc lập thường tranh luận về việc AI thu thập dữ liệu. Các trang SMB Shopify, WordPress và Wix thường muốn được tìm thấy. Chúng tôi so sánh tỷ lệ chặn các trình thu thập AI lớn trên cả hai khung.

::stat-row
---
items:
  - value: "62.9%"
    label: "Nhà xuất bản chặn ít nhất một trình thu thập AI không phải Google/Bing mà chúng tôi theo dõi."
    source: "Đợt thí điểm nhà xuất bản vs SMB của SEOExpress.ai, tháng 12 năm 2026 (n=35 nhà xuất bản)"
  - value: "13%"
    label: "Cửa hàng SMB chặn ít nhất một trình thu thập AI không phải Google/Bing mà chúng tôi theo dõi."
    source: "Đợt thí điểm nhà xuất bản vs SMB của SEOExpress.ai, tháng 12 năm 2026 (n=100 SMB)"
  - value: "42.9%"
    label: "Tỷ lệ nhà xuất bản chặn GPTBot."
    source: "Đợt thí điểm nhà xuất bản vs SMB của SEOExpress.ai, tháng 12 năm 2026 (n=35)"
---
::

## Tỷ lệ chặn

| Bot | Nhà xuất bản (n=35) | Cửa hàng SMB (n=100) |
|---|---:|---:|
| GPTBot | 42.9% | 4% |
| OAI-SearchBot | 25.7% | 3% |
| ClaudeBot | 57.1% | 7% |
| PerplexityBot | 42.9% | 6% |
| Google-Extended | 28.6% | 5% |
| CCBot | 57.1% | 9% |
| Bất kỳ bot AI nào chúng tôi theo dõi* | 62.9% | 13% |

\*Không coi chỉ Googlebot/Bingbot là một “chặn AI” trong tổng hợp any-AI.

::bar-chart
---
title: "Tỷ lệ chặn GPTBot"
unit: "%"
max: 100
items:
  - label: "Nhà xuất bản"
    value: 42.9
  - label: "Cửa hàng SMB"
    value: 4
source: "Đợt thí điểm nhà xuất bản vs SMB của SEOExpress.ai, tháng 12 năm 2026"
---
::

## Điều này có ý nghĩa gì

1. **Động lực của nhà xuất bản và SMB khác nhau** — hãy kỳ vọng tỷ lệ chặn bot huấn luyện cao hơn trên tên miền tin tức.
2. **Cửa hàng SMB sao chép robots.txt của nhà xuất bản** có thể vô tình từ chối các bề mặt trả lời mà họ muốn.
3. **So sánh GPTBot với OAI-SearchBot** trước khi dán một danh sách “chặn AI.”
4. **Đây là quyền truy cập, không phải chất lượng trích dẫn.**

## Kiểm tra quy tắc của bạn

- [Công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker)

## Ghi chú về phương pháp

- Khung nhà xuất bản: tên miền tin tức/truyền thông chọn lọc trong pool thu thập.
- Khung SMB: phát hiện Shopify / WordPress / Wix (và các khung gắn nhãn).
- Chỉ các trang đọc được.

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

Các chỉ số tổng hợp của nghiên cứu này được cố định trong `research/benchmarks-2026/studies/publishers-vs-smb-ai-bots/summary.json` trong kho mã của sản phẩm. Pool thu thập chung nằm tại `research/benchmarks-2026/pool/results.jsonl`. Chúng tôi không công bố danh sách khách hàng tiềm năng hay email. Khi trích dẫn một con số, hãy nêu tên nghiên cứu, tháng (tháng 12 năm 2026), và **n** in cạnh con số đó.

Các công cụ miễn phí liên quan trên SEOExpress.ai: [công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker), [công cụ tạo llms.txt](/tools/llms-txt-generator), và [công cụ tạo schema markup](/tools/schema-generator). Các hướng dẫn Learn liên quan gồm [trình thu thập dữ liệu AI và robots.txt](/learn/ai-crawlers-robots-txt), [giải thích về llms.txt](/learn/llms-txt-explained), và [schema markup](/learn/schema-markup-guide).

## Kết luận

Nhà xuất bản và cửa hàng SMB không chặn trình thu thập AI với cùng tỷ lệ. Trong đợt thí điểm này (**35** nhà xuất bản vs **100** SMB), hãy dùng bảng khi bạn giải thích vì sao robots.txt “mặc định truyền thông” là bản dán kém cho cửa hàng muốn nhận giới thiệu từ AI.
