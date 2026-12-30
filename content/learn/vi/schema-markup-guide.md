---
title: "Đánh dấu schema: dữ liệu có cấu trúc cho Google và AI"
description: "Đánh dấu schema (JSON-LD) là gì, nên dùng loại nào cho doanh nghiệp, sản phẩm, câu hỏi thường gặp hay bài viết, kèm ví dụ để sao chép và cách kiểm tra."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:5", "platform:4"]
takeaways:
  - "Đánh dấu schema là một khối mã nêu các thông tin về một trang bằng một bộ từ vựng dùng chung (schema.org), để máy móc không phải đoán."
  - "JSON-LD là định dạng Google khuyên dùng. Bạn dán nó vào trang và nó không làm thay đổi cách trang hiển thị."
  - "Hãy bắt đầu với Organization hoặc LocalBusiness, sau đó đến Product, Article và BreadcrumbList. Chỉ đánh dấu những gì hiển thị trên trang."
  - "Schema không bảo đảm bạn sẽ có kết quả nhiều định dạng (rich results) hay được AI nhắc đến. Hiện nay Google chỉ hiển thị một số loại, chẳng hạn FAQ và HowTo, trong những trường hợp hạn chế."
faq:
  - q: "Tôi có cần lập trình viên để thêm schema không?"
    a: "Không nhất thiết. Bạn có thể tạo mã bằng công cụ tạo schema miễn phí của chúng tôi rồi dán vào trang của bạn hoặc vào trường mã tùy chỉnh trên nền tảng bạn dùng. Các plugin SEO trên WordPress và ứng dụng trên Shopify cũng có thể thêm schema."
  - q: "Schema có giúp cải thiện thứ hạng không?"
    a: "Google đã nói rằng dữ liệu có cấu trúc không phải là yếu tố xếp hạng trực tiếp, nhưng nó giúp Google hiểu các trang và có thể giúp bạn đủ điều kiện hiển thị kết quả nhiều định dạng. Nó cũng cung cấp cho các hệ thống AI những thông tin rõ ràng hơn để đọc."
  - q: "Tôi có thể thêm schema cho những thứ không có trên trang không?"
    a: "Không. Nguyên tắc của Google yêu cầu phần đánh dấu phải khớp với nội dung hiển thị. Đánh dấu thông tin bị ẩn hoặc sai sự thật có thể dẫn đến hình phạt thủ công."
  - q: "Loại nào phù hợp nhất cho doanh nghiệp địa phương?"
    a: "Hãy dùng LocalBusiness hoặc một loại con cụ thể hơn như Restaurant, Dentist hay Store, kèm địa chỉ, số điện thoại, giờ mở cửa và trang web của bạn."
  - q: "Làm thế nào để kiểm tra schema?"
    a: "Hãy dùng Rich Results Test của Google để xem trang có đủ điều kiện hiển thị kết quả nhiều định dạng hay không, và Schema Markup Validator tại validator.schema.org để kiểm tra cú pháp nói chung."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "what-is-seo"]
cta:
  text: "Bạn chưa rõ trang nào của mình đang thiếu schema? Hãy chạy một lượt kiểm tra trang web miễn phí."
  button: "Kiểm tra trang web miễn phí"
translatedFrom: "833ef0b54e9a8263"
---

**Đánh dấu schema**, còn gọi là dữ liệu có cấu trúc, là một khối mã nhỏ mô tả các thông tin trên trang (bạn là ai, bạn bán gì, giờ mở cửa, giá cả, những câu hỏi bạn giải đáp) bằng một bộ từ vựng mà công cụ tìm kiếm và hệ thống AI dùng chung. Bộ từ vựng đó có tên là schema.org, và định dạng được khuyên dùng là **JSON-LD**.

Không có schema, máy móc phải tự suy ra từ câu chữ của bạn rằng “Mở cửa thứ Hai đến thứ Sáu, 9 giờ sáng đến 6 giờ chiều” là giờ mở cửa. Có schema, bạn nói thẳng điều đó.

## Vì sao schema quan trọng với SEO và GEO

| Lợi ích | Schema giúp như thế nào |
|---|---|
| **Dễ hiểu** | Công cụ tìm kiếm và hệ thống AI đọc được thông tin của bạn mà không phải đoán |
| **Kết quả nhiều định dạng** | Một số loại giúp kết quả của bạn đủ điều kiện hiển thị nổi bật hơn, chẳng hạn kèm giá và điểm đánh giá của sản phẩm |
| **Thực thể rõ ràng** | Gắn các trang của bạn với một doanh nghiệp hoặc một cá nhân duy nhất, nhờ đó hỗ trợ việc AI đề xuất bạn |
| **Tính nhất quán** | Một nguồn thông tin chuẩn, rõ ràng và có cấu trúc cho tên, địa chỉ, số điện thoại và các URL |

Schema không phải là phép màu. Google đã nói rằng dữ liệu có cấu trúc không phải là yếu tố xếp hạng trực tiếp, và không phần đánh dấu nào bảo đảm bạn có kết quả nhiều định dạng hay được AI nhắc đến.

## Schema trông như thế nào

Đây là JSON-LD cho một doanh nghiệp địa phương. Nó nằm trong một thẻ script trên trang và khách truy cập không nhìn thấy.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "CafeOrCoffeeShop",
  "name": "Blue Door Cafe",
  "url": "https://bluedoor.example",
  "telephone": "+852 1234 5678",
  "priceRange": "$$",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "12 Example Street",
    "addressLocality": "Mong Kok",
    "addressRegion": "Kowloon",
    "addressCountry": "HK"
  },
  "openingHours": ["Mo-Su 08:00-18:00"]
}
</script>
```

Bạn có thể tạo đoạn mã này mà không cần viết code bằng [công cụ tạo schema miễn phí](/tools/schema-generator).

## Nên dùng loại nào

| Trang của bạn | Loại schema | Thuộc tính chính |
|---|---|---|
| Toàn bộ công ty | `Organization` | tên, URL, logo, đầu mối liên hệ, hồ sơ mạng xã hội |
| Doanh nghiệp địa phương | `LocalBusiness` hoặc một loại con | địa chỉ, số điện thoại, giờ mở cửa, khoảng giá |
| Trang sản phẩm | `Product` + `Offer` | tên, hình ảnh, thương hiệu, giá, đơn vị tiền tệ, tình trạng còn hàng, đánh giá |
| Bài blog hoặc hướng dẫn | `Article` (hoặc `BlogPosting`) | tiêu đề, tác giả, datePublished, dateModified, hình ảnh |
| Trang có phần hỏi đáp | `FAQPage` | các câu hỏi và câu trả lời được chấp nhận |
| Đường dẫn điều hướng | `BreadcrumbList` | vị trí, tên, URL của từng cấp |
| Cá nhân (tác giả) | `Person` | tên, chức danh, liên kết hồ sơ |
| Sự kiện | `Event` | tên, ngày bắt đầu, địa điểm, thông tin vé |
| Công thức nấu ăn, khóa học, video | `Recipe`, `Course`, `VideoObject` | các chi tiết riêng của từng loại |

## Ba cách viết schema

| Định dạng | Đó là gì | Nhận định của chúng tôi |
|---|---|---|
| **JSON-LD** | Một khối script riêng, tách khỏi bố cục trang của bạn | Được Google khuyên dùng; dễ viết, dễ kiểm tra và dễ bảo trì nhất |
| **Microdata** | Các thuộc tính được thêm vào bên trong những thẻ HTML hiển thị của bạn | Dùng được, nhưng dính chặt vào thiết kế trang và khó bảo trì |
| **RDFa** | Một định dạng khác cũng dựa trên thuộc tính | Hiếm khi là lựa chọn phù hợp cho một trang web nhỏ |

## Nên thêm schema nào trước? Xếp hạng cho doanh nghiệp nhỏ

Hãy bắt đầu từ trên xuống và dừng lại khi không còn trang nào phù hợp. Điểm số là nhận định của ban biên tập chúng tôi về giá trị đối với một trang web doanh nghiệp nhỏ điển hình.

::ranking-table
---
title: "Các loại schema nên thêm trước (nhận định của ban biên tập)"
scoreLabel: "Mức ưu tiên"
headers: ["Phù hợp nhất cho", "Công sức", "Lợi ích chính"]
rows:
  - name: "LocalBusiness (hoặc một loại con cụ thể)"
    score: 94
    cells: ["Cửa hàng, phòng khám, nhà hàng, dịch vụ", "Thấp", "Tên, địa chỉ, số điện thoại, giờ mở cửa rõ ràng cho tìm kiếm và AI"]
  - name: "Organization"
    score: 88
    cells: ["Mọi doanh nghiệp", "Thấp", "Một danh tính rõ ràng: tên, logo, các hồ sơ"]
  - name: "Product kèm Offer"
    score: 84
    cells: ["Cửa hàng trực tuyến", "Trung bình", "Giá, tình trạng còn hàng và điểm đánh giá mà máy móc đọc được"]
  - name: "BreadcrumbList"
    score: 70
    cells: ["Trang web có nhiều cấp", "Thấp", "Đường dẫn hiển thị gọn gàng hơn trong kết quả tìm kiếm"]
  - name: "Article"
    score: 64
    cells: ["Blog và hướng dẫn", "Thấp", "Nêu rõ tác giả và ngày tháng"]
  - name: "FAQPage"
    score: 58
    cells: ["Trang có phần hỏi đáp thật", "Thấp", "Mô tả phần hỏi đáp cho máy móc (kết quả nhiều định dạng bị hạn chế)"]
  - name: "Person (tác giả)"
    score: 52
    cells: ["Nội dung do chuyên gia thực hiện", "Thấp", "Hỗ trợ độ tin cậy và sự rõ ràng về thực thể"]
note: "Lợi ích đối với câu trả lời của AI là hợp lý nhưng chưa được nhà cung cấp nào xác nhận. Giá trị đối với tìm kiếm phụ thuộc vào việc Google hiện hỗ trợ những kết quả nhiều định dạng nào."
---
::

## Ví dụ về một sản phẩm

Một cửa hàng trực tuyến có thể mô tả một sản phẩm như sau. Mọi giá trị đều phải khớp với những gì khách truy cập thấy trên trang.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Handmade ceramic mug, 350 ml",
  "image": "https://shop.example/images/mug.jpg",
  "brand": { "@type": "Brand", "name": "Example Studio" },
  "offers": {
    "@type": "Offer",
    "price": "180.00",
    "priceCurrency": "HKD",
    "availability": "https://schema.org/InStock",
    "url": "https://shop.example/products/ceramic-mug"
  }
}
</script>
```

## Nên đưa vào những gì, theo từng loại trang

| Loại trang | Luôn đưa vào | Đưa vào khi bạn có | Bỏ qua nếu không có thật |
|---|---|---|---|
| **Trang chủ** | Tên, URL, logo của Organization | Liên kết hồ sơ mạng xã hội, đầu mối liên hệ | Giải thưởng và điểm đánh giá mà bạn không thể trưng ra |
| **Trang liên hệ hoặc địa điểm** | Tên, địa chỉ, số điện thoại của LocalBusiness | Giờ mở cửa, khoảng giá, liên kết bản đồ | Những khu vực mà bạn không thật sự phục vụ |
| **Trang sản phẩm** | Tên, hình ảnh của Product, giá và đơn vị tiền tệ của Offer | Thương hiệu, SKU, tình trạng còn hàng, đánh giá | Điểm đánh giá không hiển thị trên trang |
| **Hướng dẫn hoặc bài blog** | Tiêu đề, ngày tháng, tác giả của Article | Hình ảnh, đơn vị xuất bản | Tác giả không thật sự viết bài đó |
| **Phần câu hỏi thường gặp (FAQ)** | Nội dung câu hỏi và câu trả lời đúng như đang hiển thị | Liên kết đến phần đó trên trang | Câu hỏi bị ẩn với khách truy cập |

## Google vẫn còn hiển thị những gì

Google thay đổi những kết quả nhiều định dạng mà họ hiển thị. Hai ví dụ thường gặp:

| Loại | Tình trạng (hãy xem tài liệu hiện hành của Google) |
|---|---|
| Kết quả nhiều định dạng FAQ | Từ tháng 8 năm 2023, chỉ hiển thị cho các trang web chính phủ và y tế nổi tiếng, có thẩm quyền |
| Kết quả nhiều định dạng HowTo | Đã bị gỡ khỏi Google Search vào tháng 9 năm 2023 |
| Product, Review snippets, Breadcrumb, Article | Vẫn được hỗ trợ trong nhiều trường hợp |

Ngay cả khi kết quả nhiều định dạng không được hiển thị, phần đánh dấu chính xác vẫn mô tả nội dung của bạn cho máy móc, còn phần câu hỏi thường gặp và các bước hiển thị trên trang vẫn hữu ích cho người đọc và cho những hệ thống AI đọc trang đó.

## Bảy quy tắc để đánh dấu tốt

::checklist
---
title: "Các quy tắc về schema"
items:
  - "Chỉ đánh dấu những gì khách truy cập nhìn thấy được trên chính trang đó."
  - "Dùng loại cụ thể nhất phù hợp (Dentist thay vì LocalBusiness)."
  - "Điền các thuộc tính bắt buộc và được khuyến nghị của loại đó, và bỏ qua những gì bạn không biết thay vì đoán."
  - "Giữ các giá trị giống hệt với trang và với những nơi khác đăng thông tin của bạn (tên, địa chỉ, số điện thoại, giá)."
  - "Dùng URL tuyệt đối và ngày tháng theo chuẩn ISO (2026-12-08)."
  - "Cập nhật khi giá, giờ mở cửa hoặc tình trạng hàng thay đổi."
  - "Kiểm tra tính hợp lệ trước và sau khi đăng."
---
::

## Những sai lầm thường gặp

| Lỗi | Vì sao đó là vấn đề | Cách khắc phục |
|---|---|---|
| Đánh dấu nội dung không có trên trang | Vi phạm nguyên tắc; có nguy cơ bị hình phạt thủ công (manual action) | Chỉ mô tả nội dung hiển thị |
| Điểm đánh giá giả hoặc tự viết | Gây hiểu lầm và trái với nguyên tắc | Chỉ dùng đánh giá thật, có hiển thị trên trang |
| Giá hoặc giờ mở cửa không khớp | Khiến cả máy móc lẫn khách hàng bối rối | Tạo schema từ cùng nguồn dữ liệu với trang |
| Các khối trùng lặp, mâu thuẫn nhau | Plugin và giao diện (theme) có thể cùng thêm schema | Mỗi loại chỉ giữ một nguồn; kiểm tra mã nguồn của trang |
| JSON không hợp lệ (thiếu dấu phẩy hoặc dấu ngoặc kép) | Cả khối bị bỏ qua | Kiểm tra bằng Schema Markup Validator |

## Cách thêm schema

| Nền tảng | Lựa chọn |
|---|---|
| Mọi trang web | Dán khối script vào phần head hoặc body của trang, hoặc vào trường “custom code” (mã tùy chỉnh) |
| WordPress | Một plugin SEO như Yoast SEO hoặc Rank Math, hoặc một plugin chèn mã vào header và footer |
| Shopify | Nhiều giao diện đã có sẵn schema sản phẩm; nếu cần thêm, hãy chỉnh sửa giao diện hoặc dùng một ứng dụng |
| Wix | Dùng các tùy chọn dữ liệu có cấu trúc trong bộ công cụ SEO hoặc mã tùy chỉnh, tùy theo gói |

## Cách kiểm tra

::process-steps
---
title: "Kiểm tra qua ba bước"
items:
  - title: "Rich Results Test"
    body: "Dán URL của trang hoặc đoạn mã vào Rich Results Test của Google để xem trang đủ điều kiện cho những kết quả nhiều định dạng nào và có lỗi gì không."
  - title: "Schema Markup Validator"
    body: "validator.schema.org kiểm tra cú pháp và từ vựng cho mọi loại schema, không chỉ những loại của Google."
  - title: "Search Console"
    body: "Sau khi Google thu thập dữ liệu (crawl) các trang của bạn, các báo cáo Enhancements (Cải tiến) sẽ cho thấy lỗi và cảnh báo trên toàn bộ trang web."
---
::

## Schema và câu trả lời của AI: điều chúng ta biết và điều chưa biết

Đánh dấu schema thường được mô tả như một lối tắt để lọt vào câu trả lời của AI. Sự thật thì khiêm tốn hơn, và bạn nên hiểu rõ điều đó trước khi đầu tư thời gian.

**Điều chắc chắn**. Dữ liệu có cấu trúc làm cho các thông tin trên trang trở nên rõ ràng, không thể hiểu lầm đối với bất kỳ máy móc nào đọc trang đó. Công cụ tìm kiếm có thể xác nhận rằng một con số là giá và một mốc ngày giờ là giờ mở cửa. Điều đó giúp giảm sai sót khi thông tin của bạn được hiển thị trên bản đồ, trong kết quả nhiều định dạng và bảng tri thức (knowledge panel), những nơi mà các sản phẩm AI thường lấy dữ liệu.

**Điều hợp lý nhưng chưa được xác nhận**. Trợ lý AI đọc phần văn bản của trang trước tiên, và chưa nhà cung cấp nào công bố rằng dữ liệu có cấu trúc làm tăng khả năng được nêu tên trong câu trả lời. Lý do nên thêm nó là các thông tin rõ ràng, nhất quán thì dễ trích xuất và dễ đối chiếu với các nguồn khác hơn. Hãy coi đó là một yếu tố đầu vào ít tốn kém, chứ không phải một đòn bẩy tự nó tạo ra kết quả.

**Điều không đúng**. Đánh dấu không làm cho một trang yếu lên hạng, không thể thêm những thông tin không có trên trang, và điểm đánh giá bịa đặt có thể khiến bạn bị phạt. Nếu trang hiển thị sơ sài hoặc mâu thuẫn, schema hoàn hảo đến đâu cũng không cứu được.

Kết luận thực tế là hãy viết nội dung trang cho rõ ràng trước, rồi thêm schema để xác nhận nội dung đó, sao cho cả hai cùng nói một điều. Công cụ tạo schema miễn phí của chúng tôi dựng sẵn các khối phổ biến nhất, còn công cụ kiểm tra trang web của chúng tôi chỉ ra những trang còn thiếu chúng.

## Quy trình năm bước cho một trang web nhỏ

1. **Liệt kê các loại trang của bạn**. Hầu hết trang web nhỏ đều có một trang chủ, một trang liên hệ hoặc địa điểm, vài trang dịch vụ hoặc sản phẩm, và một vài bài hướng dẫn.
2. **Ghép mỗi loại trang với một loại schema** dựa theo bảng ở trên, bắt đầu từ những dòng có mức ưu tiên cao nhất.
3. **Tạo mã** bằng [công cụ tạo schema miễn phí](/tools/schema-generator), hoặc để plugin SEO hay giao diện của bạn tự tạo. Điền mọi trường theo đúng thông tin trên trang để các giá trị khớp nhau.
4. **Kiểm tra theo hai cách**. Chạy Rich Results Test cho các tính năng của Google và Schema Markup Validator cho cú pháp nói chung. Sửa lỗi trước, rồi đến những cảnh báo có liên quan đến bạn.
5. **Đặt lời nhắc trong lịch**. Rà soát giá, giờ mở cửa và tình trạng hàng mỗi khi chúng thay đổi, và kiểm tra toàn bộ mỗi quý một lần.

## Các bước tiếp theo

Hãy tạo khối đầu tiên của bạn bằng [công cụ tạo schema miễn phí](/tools/schema-generator), sau đó đọc [trợ lý AI chọn ai để đề xuất như thế nào](/learn/how-ai-assistants-choose-who-to-recommend) để thấy các thông tin có cấu trúc đóng vai trò gì. Bạn chưa rõ trang nào của mình đang thiếu schema? Một lần [kiểm tra trang web miễn phí](/free-check) sẽ xem toàn bộ trang web của bạn và cho bạn biết.
