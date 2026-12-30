---
title: "Chúng tôi đã kiểm tra 100 cửa hàng Shopify gắn nhãn Hồng Kông về mức sẵn sàng cho tìm kiếm AI"
description: "Nghiên cứu thí điểm gốc: 100 cửa hàng Shopify từ một danh bạ công khai ở Hồng Kông được kiểm tra về OAI-SearchBot, GPTBot, llms.txt và schema trên trang chủ, kèm phương pháp và các giới hạn được nêu thẳng thắn."
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Trong đợt thí điểm 100 cửa hàng này, 0% chặn OAI-SearchBot (tìm kiếm ChatGPT) trong robots.txt."
  - "3% chặn GPTBot; 4% không có llms.txt; 7% không có schema nào phát hiện được trên trang chủ."
  - "Cài đặt mặc định của nền tảng Shopify hiện cung cấp Agent Instructions tại /llms.txt cho nhiều cửa hàng lớn."
  - "Việc trình thu thập dữ liệu truy cập được về mặt kỹ thuật không đồng nghĩa với việc được giới thiệu; bạn vẫn cần đo riêng mức độ AI nhắc đến mình."
faq:
  - q: "Chặn GPTBot có khiến cửa hàng biến mất khỏi tìm kiếm ChatGPT không?"
    a: "Chỉ riêng việc đó thì không. OpenAI ghi rõ OAI-SearchBot dùng cho tìm kiếm ChatGPT và GPTBot dùng cho huấn luyện. Trong đợt thí điểm này, chúng tôi chỉ coi việc chặn OAI-SearchBot là “khó xuất hiện trong tìm kiếm ChatGPT”."
  - q: "100 cửa hàng có đủ không?"
    a: "Đây là nguồn dữ liệu sơ cấp ở mức thí điểm, không phải một cuộc tổng điều tra. Chúng tôi nêu rõ khung chọn mẫu (danh sách gắn nhãn Hồng Kông của StoreDetector) và việc một số ứng viên không đọc được do giới hạn tần suất truy cập."
  - q: "Các bạn có dùng AI trả phí để chấm điểm cửa hàng không?"
    a: "Không. Tác vụ hàng loạt chỉ tải trang chủ, robots.txt và llms.txt, cùng loại kiểm tra miễn phí như các công cụ công khai của chúng tôi."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "Xem robots.txt của bạn có cho phép GPTBot, OAI-SearchBot và các trình thu thập dữ liệu AI khác hay không."
  button: "Mở công cụ kiểm tra robots.txt miễn phí"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "755d1d549fde9e62"
translatedFromCard: "2b1a7fdb7057788a"
---

Chúng tôi đã thực hiện một **đợt kiểm tra kỹ thuật thí điểm** trên 100 cửa hàng Shopify đang hoạt động, được gắn nhãn Hồng Kông trong một danh bạ cửa hàng công khai. Câu hỏi rất đơn giản: có bao nhiêu cửa hàng trông như “vô hình” với ChatGPT, dựa trên ba tín hiệu mà công cụ quét của chúng tôi vốn đã đo: quy tắc cho trình thu thập dữ liệu trong robots.txt, tệp `llms.txt` và schema markup trên trang chủ.

Câu trả lời ngắn gọn không giống những tiêu đề gây hoang mang. **Không cửa hàng nào trong 100 cửa hàng chặn OAI-SearchBot**, trình thu thập dữ liệu mà OpenAI ghi rõ là dùng cho tìm kiếm ChatGPT. Một vài cửa hàng vẫn chặn GPTBot (huấn luyện), một vài cửa hàng thiếu schema trên trang chủ, và một vài cửa hàng không có `llms.txt`. Phần lớn mẫu đã cho phép các trình thu thập dữ liệu liên quan đến ChatGPT và cung cấp dữ liệu có cấu trúc.

Đây là một đợt thí điểm, không phải tổng điều tra mọi cửa hàng Shopify ở châu Á. Các con số dưới đây chỉ lấy từ những cửa hàng mà chúng tôi đọc được đầy đủ.

::stat-row
---
items:
  - value: "0%"
    label: "Tỷ lệ cửa hàng trong đợt thí điểm 100 cửa hàng chặn OAI-SearchBot (tìm kiếm ChatGPT) trong robots.txt."
    source: "Đợt thí điểm mức sẵn sàng cho AI của SEOExpress.ai, tháng 12 năm 2026 (n=100 cửa hàng Shopify)"
  - value: "3%"
    label: "Tỷ lệ chặn GPTBot (trình thu thập dữ liệu huấn luyện của OpenAI)."
    source: "Đợt thí điểm mức sẵn sàng cho AI của SEOExpress.ai, tháng 12 năm 2026 (n=100)"
  - value: "7%"
    label: "Tỷ lệ không có schema markup nào phát hiện được trên trang chủ."
    source: "Đợt thí điểm mức sẵn sàng cho AI của SEOExpress.ai, tháng 12 năm 2026 (n=100)"
---
::

## Chúng tôi đã đo những gì

Chúng tôi dùng lại chính các bước kiểm tra miễn phí, chỉ qua HTTP, đứng sau các công cụ công khai và lượt quét trước khi đăng ký của mình, không gọi AI trả phí và không tạo báo cáo GEO đầy đủ cho khách hàng.

| Tín hiệu | Cách chúng tôi đọc | Vì sao quan trọng |
|---|---|---|
| **OAI-SearchBot** | Quy tắc robots.txt cho đường dẫn trang chủ | Trình thu thập dữ liệu của OpenAI để tìm trang web trích dẫn trong tìm kiếm ChatGPT |
| **GPTBot** | Cùng bộ đọc robots.txt | Thu thập dữ liệu huấn luyện và mô hình, một quyết định tách biệt với tìm kiếm |
| **ChatGPT-User** | Cùng bộ đọc robots.txt | Tải một trang khi có người yêu cầu ChatGPT mở trang đó |
| **llms.txt** | GET `/llms.txt`; tính là có nếu nội dung không phải HTML và dài hơn 20 ký tự | Bản đồ dạng văn bản thuần mà một số tác tử đọc; không phải nhà cung cấp lớn nào cũng đã xác nhận có dùng |
| **Schema** | JSON-LD `@type` và microdata `itemtype` trên trang chủ | Giúp máy hiểu doanh nghiệp, sản phẩm và câu hỏi thường gặp |

Trong nghiên cứu này, “khó xuất hiện trong tìm kiếm ChatGPT” nghĩa là **OAI-SearchBot bị chặn**. Chỉ chặn GPTBot thì không bị coi là vô hình trong tìm kiếm ChatGPT. Điều này khớp với cách OpenAI tách riêng trình thu thập dữ liệu huấn luyện và trình thu thập dữ liệu tìm kiếm trong tài liệu, cũng như mẹo chúng tôi đã hiển thị trong sản phẩm.

## Cách chúng tôi xây dựng mẫu

1. Lấy các tên miền ứng viên từ [danh sách Shopify Hồng Kông của StoreDetector](https://storedetector.com/shopify-stores/hong-kong) công khai (bảng xếp hạng theo lưu lượng, tính đến giữa tháng 12 năm 2026).
2. Kiểm tra từng ứng viên bằng script hàng loạt của chúng tôi (`scripts/benchmark-ai-readiness.mjs`): trang chủ, robots.txt, llms.txt, nhận diện Shopify, các loại schema.
3. Giữ lại các cửa hàng mà bộ nhận diện nền tảng xác nhận là **Shopify** và trang chủ đọc được.
4. Cố định **100** cửa hàng đầu tiên được xác nhận là Shopify, theo thứ tự ứng viên, làm mẫu thí điểm.

Nhãn quốc gia lấy từ danh bạ, không phải do chúng tôi tự suy ra thị trường từ tên miền cấp cao nhất (TLD). Một số thương hiệu trong danh sách bán hàng ra quốc tế; hãy xem “gắn nhãn Hồng Kông” là khung chọn mẫu, không phải bằng chứng rằng mọi nhà bán hàng chỉ là cửa hàng địa phương.

::callout{type="warning" title="Giới hạn của đợt thí điểm"}
Chúng tôi không thể đưa vào mọi ứng viên: một số máy chủ giới hạn tần suất hoặc yêu cầu xác minh với các lượt tải tự động (HTTP 429). Đợt thí điểm gồm 100 cửa hàng Shopify đầu tiên mà chúng tôi đọc được đầy đủ, không phải mẫu ngẫu nhiên từ toàn bộ hơn 12.000 cửa hàng gắn nhãn Hồng Kông trong chỉ mục đó. Kết quả có thể nghiêng về những cửa hàng phản hồi một trình thu thập dữ liệu lịch sự.
::

## Kết quả

### Trình thu thập dữ liệu của ChatGPT

| Bot | Cho phép | Chặn |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

Vậy trong mẫu đọc được này, **quyền truy cập của tìm kiếm ChatGPT hầu như không bao giờ bị tắt trong robots.txt**. Khoảng trống còn lại nằm ở chỗ khác: chất lượng nội dung, việc được trích dẫn, và trợ lý AI có thực sự nhắc tên thương hiệu khi người dùng hỏi hay không. Đó là điều mà một lượt quét mức hiển thị AI đầy đủ đo lường, không phải đợt thí điểm kỹ thuật này.

### llms.txt

| Có | Thiếu |
|---|---|
| 96 (96%) | 4 (4%) |

Kiểm tra ngẫu nhiên cho thấy nhiều tệp là “**Agent Instructions**” kiểu Shopify dành cho tác tử mua sắm (Shop skill / UCP), không phải llms.txt do thương hiệu tự viết. Theo định nghĩa của chúng tôi, đó vẫn là một phản hồi `/llms.txt` thật. Điều này cũng có nghĩa là cài đặt mặc định của nền tảng hiện làm thay phần lớn công việc mà các nhà bán hàng nhỏ trước đây thường bỏ qua.

Không phải nhà cung cấp AI lớn nào cũng đã xác nhận họ dùng llms.txt khi trả lời câu hỏi. Hãy coi việc thiếu tệp là một chỗ sửa rẻ, không phải bằng chứng rằng bạn vô hình.

### Schema trên trang chủ

| Tìm thấy loại schema nào đó | Không tìm thấy |
|---|---|
| 93 (93%) | 7 (7%) |

Hầu hết cửa hàng đã cung cấp ít nhất JSON-LD Organization (hoặc loại tương tự). Nhóm nhỏ không có schema trên trang chủ là thiếu sót kỹ thuật rõ ràng hơn trong đợt thí điểm này.

### Kết hợp “yếu cả ba mặt”

**0 trên 100** cửa hàng vừa chặn OAI-SearchBot **và** thiếu llms.txt **và** thiếu schema. Tổ hợp đáng sợ đó gần như không xuất hiện trong mẫu này.

::bar-chart
---
title: "Tỷ lệ của đợt thí điểm 100 cửa hàng có từng khoảng trống"
unit: "%"
max: 100
items:
  - label: "Chặn OAI-SearchBot"
    value: 0
  - label: "Chặn GPTBot"
    value: 3
  - label: "Thiếu llms.txt"
    value: 4
  - label: "Không có schema trên trang chủ"
    value: 7
source: "Đợt thí điểm mức sẵn sàng cho AI của SEOExpress.ai, tháng 12 năm 2026 (n=100 cửa hàng Shopify)"
---
::

## Điều này có ý nghĩa gì với nhà bán hàng Shopify

1. **Đừng mặc định robots.txt là vấn đề chính của bạn với ChatGPT.** Trong đợt thí điểm này, hiếm khi đúng như vậy. Dù vậy, vẫn nên xác minh bằng công cụ kiểm tra, vì cài đặt mặc định và ứng dụng có thể thay đổi.
2. **Kiểm tra GPTBot riêng** nếu bạn muốn từ chối việc dùng dữ liệu để huấn luyện. Ba cửa hàng đã chặn nó nhưng vẫn để trình thu thập dữ liệu tìm kiếm truy cập.
3. **Xác nhận schema trên trang chủ thật**, không chỉ trong màn hình cài đặt của ứng dụng. Bảy cửa hàng không có schema nào mà chúng tôi phát hiện được.
4. **llms.txt hiện đã phổ biến trên các cửa hàng Shopify lớn**, thường thông qua tệp dành cho tác tử của nền tảng. Nếu bạn chưa có, hãy tạo một tệp; nếu tệp của bạn còn chung chung, bạn vẫn có thể cải thiện phần tóm tắt và các liên kết.
5. **Sẵn sàng về kỹ thuật ≠ được giới thiệu.** Cho phép trình thu thập dữ liệu và cung cấp schema không đảm bảo ChatGPT sẽ nhắc tên bạn. Hãy đo mức độ được nhắc đến bằng một danh sách câu hỏi cố định hoặc một lượt quét mức hiển thị.

## Cách kiểm tra cửa hàng của bạn

- [Công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker): GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot và nhiều bot khác
- [Công cụ tạo llms.txt](/tools/llms-txt-generator)
- [Công cụ tạo schema markup](/tools/schema-generator)
- Đọc thêm: [nên cho phép trình thu thập dữ liệu AI nào](/learn/ai-crawlers-robots-txt), [giải thích về llms.txt](/learn/llms-txt-explained), [hướng dẫn schema markup](/learn/schema-markup-guide)

## Ghi chú về phương pháp

- **Ngày thu thập:** 16–17 tháng 12 năm 2026 (UTC).
- **Bộ đọc:** cùng logic robots.txt như công cụ kiểm tra miễn phí của chúng tôi (quy tắc nhóm và khớp dài nhất theo kiểu RFC); nhận diện Shopify từ HTML và header của trang chủ (và DNS khi cần); schema lấy từ JSON-LD và microdata trên trang chủ.
- **Không dùng OpenRouter, không thu thập toàn bộ trang web** cho nghiên cứu này: chỉ các tín hiệu ở cấp trang chủ.
- **Khả năng tái lập:** các chỉ số tổng hợp được cố định trong `research/ai-readiness-2026/summary.json` trong kho mã của sản phẩm. Chúng tôi không công bố danh sách khách hàng tiềm năng hay email.

Chúng tôi dự định mở rộng mẫu lên khoảng ~500 cửa hàng bằng cùng script và sẽ công bố bản cập nhật nếu tỷ lệ các khoảng trống thay đổi.

## Kết luận

Dành cho nhà báo và người vận hành đang tìm nguồn dữ liệu sơ cấp: **trong 100 cửa hàng Shopify gắn nhãn Hồng Kông đọc được mà chúng tôi kiểm tra vào tháng 12 năm 2026, 0% chặn trình thu thập dữ liệu tìm kiếm của ChatGPT, 3% chặn GPTBot, 4% thiếu llms.txt và 7% thiếu schema trên trang chủ.** Câu chuyện đáng chú ý không hẳn là “ai cũng vô hình”, mà là “mặt bằng chung trên Shopify đang được nâng lên, nên sự khác biệt chuyển sang nội dung, việc được trích dẫn và mức độ AI nhắc đến được đo lường.”
