---
title: "llms.txt là gì? Tệp này làm được gì và không làm được gì"
description: "llms.txt là gì, cách viết, ai thật sự đọc nó, và vì sao nó chỉ nên là một phần bổ sung nhỏ chứ không phải chiến lược GEO chính của bạn."
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "llms.txt là một quy ước đang được đề xuất: một tệp Markdown tại yourdomain.com/llms.txt, tóm tắt trang web của bạn cho các công cụ AI và liên kết đến những trang tốt nhất của bạn."
  - "Theo những gì chúng tôi biết, các nhà cung cấp AI lớn chưa xác nhận họ dùng tệp này khi trả lời câu hỏi, và Google đã nói rằng họ không dùng nó cho Search."
  - "Thêm tệp này tốn rất ít công và có thể giúp ích cho các tác nhân AI và công cụ dành cho nhà phát triển có đọc nó, nên đây là một phần bổ sung nhỏ hợp lý, nhưng không phải đòn bẩy để tăng thứ hạng hay được đề xuất."
  - "Trang rõ ràng, dữ liệu có cấu trúc và quyền truy cập cho trình thu thập dữ liệu quan trọng hơn nhiều."
faq:
  - q: "ChatGPT, Gemini hay Claude có dùng llms.txt không?"
    a: "Chúng tôi chưa thấy các nhà cung cấp lớn xác nhận rằng họ đọc llms.txt để chọn câu trả lời, và Google đã nói rằng họ không dùng nó cho Search. Một số công cụ, trợ lý lập trình và tác nhân AI thì có đọc. Hãy xem tài liệu của nhà cung cấp để biết tình hình hiện tại."
  - q: "llms.txt có giống robots.txt không?"
    a: "Không. robots.txt cho trình thu thập dữ liệu biết chúng được và không được tải những gì. llms.txt là một bản tóm tắt mà cả người lẫn máy đều đọc được, dẫn đến những trang hữu ích nhất của bạn. Nó không chặn cũng không cho phép điều gì."
  - q: "Tôi có nên thêm tệp này không?"
    a: "Việc này chỉ mất vài phút và không gây hại gì, nên nếu có thời gian thì cứ làm, nhưng chỉ sau khi đã xong những điều cơ bản: trang có thể thu thập dữ liệu (crawl), thông tin rõ ràng, đánh dấu schema và quyền truy cập cho trình thu thập dữ liệu AI."
  - q: "llms-full.txt là gì?"
    a: "Đó là một tệp đi kèm dài hơn, không bắt buộc, chứa toàn văn các trang quan trọng ở cùng một chỗ, dành cho những công cụ muốn nạp mọi thứ trong một lần."
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Tạo một tệp llms.txt gọn gàng trong hai phút bằng công cụ tạo miễn phí, rồi kiểm tra toàn bộ trang web của bạn."
  button: "Mở công cụ tạo llms.txt"
  to: "/tools/llms-txt-generator"
translatedFrom: "c35a4bc0570ab969"
---

**llms.txt** là một đề xuất do Jeremy Howard công bố vào tháng Chín năm 2024 và được mô tả tại llmstxt.org, về một tệp Markdown đơn giản đặt ở thư mục gốc của trang web. Tệp này cung cấp cho các công cụ AI một bản tóm tắt ngắn gọn, sạch sẽ về việc bạn là ai, kèm liên kết đến những trang quan trọng nhất, không lẫn những thứ rườm rà như menu, script và quảng cáo.

## Tệp trông như thế nào

```markdown
# Blue Door Cafe

> Specialty coffee and brunch in Mong Kok, Hong Kong. Open daily 8am to 6pm.
> Dine-in, takeaway and same-day delivery within Kowloon.

## Menu and prices
- [Drinks](https://bluedoor.example/drinks): espresso, filter and seasonal drinks
- [Brunch](https://bluedoor.example/brunch): all-day brunch menu

## Visit us
- [Location and hours](https://bluedoor.example/visit): address, map, opening hours
- [Delivery](https://bluedoor.example/delivery): areas, fees and cut-off times
```

Cấu trúc gồm bốn phần: một tiêu đề, một đoạn tóm tắt đặt trong khối trích dẫn, các chi tiết tùy chọn, rồi đến các mục liên kết kèm ghi chú ngắn.

## Tệp này có giúp ích không? Một nhận định trung thực

| Câu hỏi | Những gì đã biết |
|---|---|
| Đây có phải tiêu chuẩn chính thức không? | Không. Đây là một đề xuất của cộng đồng. |
| Các nhà cung cấp AI lớn có nói rằng họ đọc tệp này để chọn câu trả lời không? | Theo chúng tôi biết thì không. Hãy xem tài liệu của họ để cập nhật. |
| Google có dùng nó cho Search không? | Google đã nói là không. |
| Có ai dùng nó không? | Một số công cụ dành cho nhà phát triển, trợ lý lập trình và framework tác nhân AI tải tệp này để lấy tài liệu ở dạng gọn gàng. |
| Nó có gây hại không? | Rất khó xảy ra, nếu nội dung chính xác và khớp với trang web của bạn. |
| Có đáng bỏ công không? | Có, ở mức nhỏ, sau khi đã xong các nền tảng cơ bản. |

::callout{type="warning" title="Đừng thổi phồng nó"}
Hãy cảnh giác với bất kỳ ai rao bán llms.txt như một cách để có thứ hạng trên ChatGPT. Trợ lý chọn nguồn dựa trên tìm kiếm và các tín hiệu chất lượng, như đã giải thích trong [trợ lý AI chọn ai để đề xuất như thế nào](/learn/how-ai-assistants-choose-who-to-recommend).
::

## So sánh llms.txt, robots.txt, sitemap.xml và schema

| Tệp hoặc đánh dấu | Mục đích | Đối tượng | Tác dụng |
|---|---|---|---|
| `robots.txt` | Cho phép hoặc chặn việc thu thập dữ liệu | Mọi trình thu thập dữ liệu | Được thực thi bởi những trình thu thập dữ liệu tuân theo nó |
| `sitemap.xml` | Liệt kê các URL bạn muốn được thu thập dữ liệu | Công cụ tìm kiếm | Giúp các trang được phát hiện |
| `llms.txt` | Tóm tắt trang web của bạn và dẫn đến các trang quan trọng | Các công cụ AI có đọc nó | Không bắt buộc, chưa được xác nhận ở hầu hết nhà cung cấp |
| Schema (JSON-LD) | Mô tả thông tin trên một trang ở dạng có cấu trúc | Công cụ tìm kiếm và hệ thống AI | Giúp máy đọc đúng thông tin |

Xem [trình thu thập dữ liệu AI và robots.txt](/learn/ai-crawlers-robots-txt) và [hướng dẫn đánh dấu schema](/learn/schema-markup-guide).

## Cách viết một tệp tốt

::checklist
---
title: "Danh sách kiểm tra llms.txt"
items:
  - "Dùng tên doanh nghiệp hoặc tên trang web làm đề mục # duy nhất."
  - "Viết phần tóm tắt bằng những thông tin thực tế: bạn làm gì, ở đâu, cho ai. Không dùng khẩu hiệu."
  - "Chỉ liệt kê những trang hữu ích nhất, không phải mọi trang."
  - "Ghi cho mỗi liên kết một ghi chú ngắn về nội dung của nó."
  - "Dùng URL đầy đủ và đảm bảo mọi liên kết đều hoạt động."
  - "Giữ cho tệp luôn chính xác và cập nhật khi giá, giờ mở cửa hoặc dịch vụ thay đổi."
  - "Đặt tệp ở thư mục gốc để nó mở được tại yourdomain.com/llms.txt."
---
::

Bạn có thể tạo tệp mà không cần tự tay viết Markdown bằng [công cụ tạo llms.txt miễn phí](/tools/llms-txt-generator).

## Đặt tệp ở đâu trên các nền tảng phổ biến

| Nền tảng | Cách làm thường gặp |
|---|---|
| WordPress | Một plugin cung cấp tệp văn bản thuần ở thư mục gốc, hoặc tải lên qua trình quản lý tệp của nhà cung cấp hosting |
| Shopify | Shopify không cho đặt tệp tùy ý ở thư mục gốc, nên hãy dùng chuyển hướng URL đến một tệp được lưu trữ sẵn hoặc một ứng dụng có hỗ trợ |
| Wix | Dùng chuyển hướng URL đến một tệp được lưu trữ sẵn, hoặc các tùy chọn tệp tùy chỉnh của Wix nếu gói của bạn có |
| Trang web tự xây dựng | Đặt `llms.txt` vào thư mục gốc của trang web |

Khả năng của các nền tảng có thay đổi, vì vậy hãy kiểm tra các tùy chọn hiện tại của nền tảng bạn dùng.

## So sánh llms.txt và llms-full.txt

| | llms.txt | llms-full.txt |
|---|---|---|
| **Nội dung** | Một bản tóm tắt ngắn và một danh sách liên kết chọn lọc | Toàn văn các trang quan trọng trong một tệp |
| **Kích thước** | Nhỏ, khoảng một hai màn hình | Có thể lớn |
| **Phù hợp nhất cho** | Mọi trang web muốn có một lối vào gọn gàng | Trang tài liệu, trung tâm trợ giúp và trang tham khảo |
| **Rủi ro** | Thấp | Trùng lặp nội dung; phải luôn đồng bộ với trang web |
| **Kết luận cho doanh nghiệp nhỏ** | Nên thêm sau khi đã xong những điều cơ bản | Thường không cần thiết |

## Bạn có nên thêm tệp này không? Bảng quyết định nhanh

| Tình huống của bạn | Có thêm llms.txt không? | Vì sao |
|---|---|---|
| Trình thu thập dữ liệu AI đang bị chặn mà bạn chưa nhận ra | **Chưa.** Hãy sửa quyền truy cập trước | Một tệp không ai truy cập được thì chẳng có tác dụng gì |
| Thông tin trên các trang của bạn sơ sài hoặc không nhất quán | **Chưa.** Hãy sửa các trang trước | llms.txt chỉ dẫn đến những gì đang có |
| Nền tảng cơ bản vững, doanh nghiệp địa phương hoặc doanh nghiệp nhỏ | **Có, như một phần bổ sung ít tốn kém** | Mười phút làm việc, hầu như không có gì bất lợi |
| Trang tài liệu, trang dành cho nhà phát triển hoặc trang phần mềm | **Có** | Công cụ dành cho nhà phát triển là nhóm đọc chính được biết đến |
| Trang web lớn với hàng nghìn trang | **Có, nhưng chọn lọc** | Làm nổi bật 10 đến 30 trang quan trọng |

## Những chỗ dễ mắc sai lầm với llms.txt

Đây là bảng xếp hạng của ban biên tập chúng tôi về những sai lầm khiến tệp trở nên vô dụng hoặc gây hiểu lầm.

::ranking-table
---
title: "Sai lầm về llms.txt (nhận định của ban biên tập)"
scoreLabel: "Thiệt hại"
headers: ["Vì sao quan trọng", "Dễ sửa không?"]
rows:
  - name: "Liên kết đến các trang bị chặn, bị hỏng hoặc bị chuyển hướng"
    score: 90
    cells: ["Dẫn các công cụ vào ngõ cụt", "Có"]
  - name: "Thông tin không khớp với trang web của bạn"
    score: 86
    cells: ["Tạo ra các nguồn mâu thuẫn nhau", "Có"]
  - name: "Liệt kê mọi trang thay vì những trang quan trọng"
    score: 70
    cells: ["Che lấp những gì quan trọng", "Có"]
  - name: "Khẩu hiệu tiếp thị thay vì thông tin thực tế"
    score: 64
    cells: ["Không có gì hữu ích để trích dẫn", "Có"]
  - name: "Không bao giờ cập nhật"
    score: 62
    cells: ["Giá và giờ mở cửa cũ vẫn nằm trên mạng", "Cần đặt lời nhắc"]
  - name: "Đặt trong thư mục con thay vì thư mục gốc"
    score: 55
    cells: ["Các công cụ sẽ không tìm ở đó", "Có"]
---
::

## Kiểm tra tệp của bạn

::process-steps
---
title: "Kiểm tra qua ba bước"
items:
  - title: "Mở tệp bằng trình duyệt"
    body: "Truy cập yourdomain.com/llms.txt. Bạn phải thấy văn bản thuần, không phải một trang web hay thông báo lỗi."
  - title: "Nhấp vào từng liên kết"
    body: "Mỗi liên kết phải mở đúng trang với phản hồi bình thường, không phải một chuỗi chuyển hướng hay trang đăng nhập."
  - title: "So sánh với trang web của bạn"
    body: "Kiểm tra xem giá, giờ mở cửa và địa chỉ có khớp với các trang đang chạy hay không, và dùng công cụ kiểm tra để xác nhận tệp được tìm thấy."
---
::

## Thứ tự ưu tiên: cần làm gì trước llms.txt

1. Đảm bảo các trình thu thập dữ liệu tìm kiếm của AI truy cập được các trang của bạn ([hướng dẫn](/learn/ai-crawlers-robots-txt)).
2. Đưa các thông tin quan trọng lên trang của bạn bằng văn bản rõ ràng.
3. Thêm [đánh dấu schema](/learn/schema-markup-guide).
4. Có được những lượt nhắc đến nhất quán trên các trang đáng tin cậy khác.
5. Sau đó mới thêm llms.txt.

## Các bước tiếp theo

Tạo tệp bằng [công cụ tạo miễn phí](/tools/llms-txt-generator), tải tệp lên, rồi xác nhận tệp mở được bằng [công cụ kiểm tra trình thu thập dữ liệu AI](/tools/robots-checker); công cụ này cũng cho bạn biết có tìm thấy tệp llms.txt hay không. llms.txt là một phần nhỏ: một lần [kiểm tra trang web miễn phí](/free-check) cho thấy mọi thứ Google và các trợ lý AI tìm thấy trên trang web của bạn.
