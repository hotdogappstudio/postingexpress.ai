---
title: "Kiểm toán chất lượng llms.txt: có mặt không đồng nghĩa với hữu ích"
description: "Đợt thí điểm phân loại 200 tệp llms.txt đang sống: 64.5% kiểu tác tử Shopify, 32.5% bản đồ thương hiệu."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "64.5% tệp trong mẫu trông như hướng dẫn tác tử Shopify."
  - "32.5% trông như bản đồ kiểu thương hiệu."
  - "25% pool đang sống rộng hơn thiếu llms.txt."
  - "Có mặt không phải bằng chứng nhà cung cấp dùng tệp."
faq:
  - q: "llms.txt kiểu tác tử Shopify có “xấu” không?"
    a: "Nó vẫn là tệp thật. Có thể giúp tác tử mua sắm nhiều hơn bản đồ thương hiệu tự viết. Hãy cải thiện phần tóm tắt và liên kết nếu bạn muốn kiểm soát thương hiệu."
  - q: "Mọi hệ thống AI đều đọc llms.txt chứ?"
    a: "Không phải nhà cung cấp nào cũng đã xác nhận có dùng. Hãy coi đó là độ rõ ràng tùy chọn, không phải bảo đảm xếp hạng."
related: ["llms-txt-explained", "ai-crawlers-robots-txt", "schema-markup-guide"]
cta:
  text: "Tạo một llms.txt rõ hơn cho các trang quan trọng của bạn."
  button: "Mở công cụ tạo llms.txt miễn phí"
  to: "/tools/llms-txt-generator"
editor: true
translatedFrom: "5a0295610fc9a229"
translatedFromCard: "c81b1d9d12bf080c"
---

Nhiều trang hiện trả về thứ gì đó tại `/llms.txt`. **Có mặt không phải chất lượng.** Chúng tôi đã phân loại tối đa 200 tệp đang sống từ đợt thu thập thành hướng dẫn tác tử kiểu Shopify, bản đồ thương hiệu, mẫu sẵn ngắn, và khác.

::stat-row
---
items:
  - value: "64.5%"
    label: "Tỷ lệ tệp llms.txt trong mẫu trông như mặc định Shopify / hướng dẫn tác tử."
    source: "Kiểm toán chất lượng llms.txt của SEOExpress.ai, tháng 12 năm 2026 (n=200)"
  - value: "32.5%"
    label: "Tỷ lệ trông như bản đồ kiểu thương hiệu (tiêu đề + liên kết / danh sách trang)."
    source: "Kiểm toán chất lượng llms.txt của SEOExpress.ai, tháng 12 năm 2026 (n=200)"
  - value: "0%"
    label: "Tỷ lệ là mẫu sẵn rất ngắn."
    source: "Kiểm toán chất lượng llms.txt của SEOExpress.ai, tháng 12 năm 2026 (n=200)"
---
::

## Phân loại (n=200 tệp có mặt)

| Lớp | Tỷ lệ |
|---|---:|
| Shopify / hướng dẫn tác tử | 64.5% |
| Bản đồ kiểu thương hiệu | 32.5% |
| Mẫu sẵn ngắn | 0% |
| Khác | 3% |

Trong pool đang sống rộng hơn (544 trang), **25%** không có `llms.txt` đạt định nghĩa của chúng tôi.

::callout{type="warning" title="llms.txt không chứng minh điều gì"}
Không phải nhà cung cấp AI lớn nào cũng đã xác nhận họ dùng llms.txt khi trả lời câu hỏi. Một tệp mạnh vẫn là thắng lợi rõ ràng với chi phí thấp; thiếu tệp không phải bằng chứng bạn vô hình.
::

## Điều này có ý nghĩa gì

1. **Nếu bạn dùng Shopify, hãy kiểm tra tệp có phải stub tác tử chung chung không** trước khi vui mừng “chúng ta đã có llms.txt.”
2. **Bản đồ thương hiệu nên liệt kê các trang bạn thực sự muốn trợ lý ưu tiên.**
3. **Mẫu sẵn ngắn hiếm khi giúp gì** ngoài việc đánh dấu một ô kiểm.
4. **Tạo rồi chỉnh sửa** — sau đó kiểm tra lại URL đang sống.

## Cách cải thiện tệp của bạn

- [Công cụ tạo llms.txt](/tools/llms-txt-generator)
- Hướng dẫn: [giải thích về llms.txt](/learn/llms-txt-explained)

## Ghi chú về phương pháp

- Có mặt = phần thân không phải HTML dài hơn 20 ký tự tại `/llms.txt`.
- Các lớp là quy tắc từ khóa / cấu trúc heuristic trên phần thân (không phải chấm biên tập của người).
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

Các chỉ số tổng hợp của nghiên cứu này được cố định trong `research/benchmarks-2026/studies/llms-txt-quality-audit/summary.json` trong kho mã của sản phẩm. Pool thu thập chung nằm tại `research/benchmarks-2026/pool/results.jsonl`. Chúng tôi không công bố danh sách khách hàng tiềm năng hay email. Khi trích dẫn một con số, hãy nêu tên nghiên cứu, tháng (tháng 12 năm 2026), và **n** in cạnh con số đó.

Các công cụ miễn phí liên quan trên SEOExpress.ai: [công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker), [công cụ tạo llms.txt](/tools/llms-txt-generator), và [công cụ tạo schema markup](/tools/schema-generator). Các hướng dẫn Learn liên quan gồm [trình thu thập dữ liệu AI và robots.txt](/learn/ai-crawlers-robots-txt), [giải thích về llms.txt](/learn/llms-txt-explained), và [schema markup](/learn/schema-markup-guide).

## Kết luận

Trong **200** tệp `llms.txt` đang sống của đợt thí điểm này, **64.5%** trông như mặc định tác tử Shopify và **32.5%** trông như bản đồ thương hiệu. Hãy trích dẫn hỗn hợp lớp, không chỉ “có / không có.”
