---
title: "Cách thiết lập Google Search Console, từng bước một"
description: "Thêm trang web vào Google Search Console, xác minh quyền sở hữu, gửi sơ đồ trang web và yêu cầu lập chỉ mục các trang, trên Shopify, Wix hay WordPress."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Google Search Console là công cụ miễn phí của Google, cho bạn biết những lượt tìm kiếm nào đưa mọi người đến trang web của bạn. Việc thiết lập mất khoảng 15 phút."
  - "Có 4 bước: thêm trang web của bạn, chứng minh bạn là chủ sở hữu, gửi sơ đồ trang web, và yêu cầu Google lập chỉ mục những trang quan trọng nhất."
  - "Trên Shopify và Wix, sơ đồ trang web nằm ở /sitemap.xml. Trên WordPress, nó nằm ở /wp-sitemap.xml, hoặc /sitemap_index.xml khi do một plugin SEO tạo ra."
  - "Hãy làm việc này trước khi kết nối Search Console với PostingExpress.ai, và đăng nhập bằng cùng một tài khoản Google, để chúng tôi đọc được số liệu Google thật của bạn."
faq:
  - q: "Google Search Console có miễn phí không?"
    a: "Có. Công cụ này miễn phí cho mọi trang web, và bạn chỉ cần một tài khoản Google."
  - q: "Tôi có cần Search Console thì trang web mới xuất hiện trên Google không?"
    a: "Không. Google vẫn có thể tìm thấy một trang web mà không cần đến nó. Search Console giúp bạn xem Google đã tìm thấy gì, báo cho Google biết sơ đồ trang web của bạn, và yêu cầu lập chỉ mục một trang sớm hơn."
  - q: "Bao lâu thì tôi thấy số liệu?"
    a: "Google cho biết dữ liệu bắt đầu xuất hiện vài ngày sau khi bạn thêm trang web. Một trang web mới, còn ít khách truy cập thì lúc đầu có thể hiển thị rất ít số liệu."
  - q: "Tôi nên chọn tài sản loại Miền hay loại Tiền tố URL?"
    a: "Loại nào cũng dùng được với PostingExpress.ai. Tài sản loại Tiền tố URL dễ xác minh hơn trên Shopify, Wix và WordPress. Tài sản loại Miền bao gồm mọi phiên bản địa chỉ của bạn, nhưng bạn phải thêm một bản ghi tại công ty nơi bạn mua tên miền."
  - q: "Sơ đồ trang web của tôi nằm ở đâu?"
    a: "Trên Shopify và Wix, hãy thêm /sitemap.xml vào cuối địa chỉ trang web của bạn. Trên WordPress, hãy thử /wp-sitemap.xml, hoặc /sitemap_index.xml nếu bạn dùng Yoast SEO hay Rank Math."
  - q: "PostingExpress.ai làm gì với Search Console của tôi?"
    a: "PostingExpress.ai chỉ đọc số liệu của bạn: lượt nhấp, số lần bạn được hiển thị, cùng những lượt tìm kiếm và những trang tạo ra các con số đó. PostingExpress.ai không bao giờ thay đổi bất cứ điều gì trong Search Console của bạn."
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "Bạn chưa rõ hôm nay Google thấy gì trên trang web của mình? Hãy dán liên kết của bạn vào để được kiểm tra miễn phí."
  button: "Kiểm tra trang web miễn phí"
translatedFrom: "3d81ed17df11b69b"
---

**Google Search Console** là công cụ miễn phí của Google dành cho chủ trang web. Công cụ này cho biết những lượt tìm kiếm nào đưa mọi người đến trang web của bạn, các trang của bạn xuất hiện trên Google thường xuyên đến mức nào, và Google có gặp khó khăn khi đọc trang nào không. Hướng dẫn này giúp bạn bắt đầu từ con số không và thiết lập xong xuôi qua 4 bước, rồi chỉ cho bạn cách kết nối với PostingExpress.ai.

Nếu bảng điều khiển của bạn hỏi “bạn đã thiết lập Google Search Console cho trang web của mình chưa?”, thì đây chính là trang bạn cần làm theo. Khi đến bước cuối cùng, hãy quay lại và nhấn “Kết nối”.

## Bạn cần gì trước khi bắt đầu

| Bạn cần | Vì sao |
|---|---|
| Một tài khoản Google | Search Console gắn với một tài khoản Google. Một tài khoản Gmail miễn phí là đủ. |
| Một trang web đã xuất bản | Google không thể xác minh một trang web còn ẩn sau mật khẩu hoặc sau trang “sắp ra mắt”. |
| Quyền vào trang quản trị trang web của bạn | Để dán một dòng mã ngắn do Google cung cấp, hoặc để cài một plugin. |
| Địa chỉ trang web của bạn, chính xác từng ký tự | Có `https://` và có hoặc không có `www`, đúng như hiển thị trên thanh địa chỉ của trình duyệt. |

::callout{type="tip"}
Hãy dùng tài khoản Google mà doanh nghiệp của bạn sẽ giữ lâu dài. Nếu một nhà thiết kế hoặc một agency thiết lập việc này bằng tài khoản riêng của họ, hãy nhờ họ thêm bạn làm chủ sở hữu sau đó.
::

## Bước 1: Thêm trang web của bạn làm một tài sản

Search Console gọi mỗi trang web là một “property” (tài sản).

::process-steps
---
items:
  - title: "Mở Search Console"
    body: "Vào search.google.com/search-console và đăng nhập bằng tài khoản Google của bạn."
  - title: "Nhấn “Add property” (Thêm trang web)"
    body: "Nút này nằm trong danh sách tài sản ở góc trên bên trái. Lần đầu bạn đăng nhập, Google hiển thị ngay biểu mẫu."
  - title: "Chọn loại tài sản"
    body: "Google có hai loại: “Miền” (Domain) và “Tiền tố URL” (URL prefix). Bảng bên dưới giúp bạn chọn."
  - title: "Nhập địa chỉ trang web của bạn"
    body: "Với “Tiền tố URL”, hãy nhập địa chỉ đầy đủ, có https://. Với “Miền”, chỉ nhập tên, ví dụ example.com."
  - title: "Nhấn “Tiếp tục”"
    body: "Lúc này Google hiển thị các cách để bạn chứng minh trang web là của mình. Đó là bước 2."
---
::

| | Tiền tố URL | Miền |
|---|---|---|
| **Bạn nhập gì** | `https://www.example.com` | `example.com` |
| **Bao gồm những gì** | Chỉ những địa chỉ bắt đầu đúng y như vậy | Mọi phiên bản: có và không có `www`, `http` và `https` |
| **Cách xác minh** | Nhiều cách, trong đó có cách thêm một dòng mã vào trang web | Chỉ bằng một bản ghi tại công ty nơi bạn mua tên miền |
| **Phù hợp nhất với** | Chủ trang web Shopify, Wix và WordPress muốn làm cho nhanh | Chủ trang web có thể thay đổi cài đặt tên miền của mình |

Cả hai loại đều dùng được với PostingExpress.ai. Nếu chưa chắc, hãy chọn “Tiền tố URL” và nhập địa chỉ đúng y như trình duyệt hiển thị khi bạn mở trang chủ.

## Bước 2: Chứng minh trang web là của bạn

Google cần bằng chứng trước khi cho bạn xem số liệu của một trang web. Cách đưa ra bằng chứng tùy thuộc vào việc trang web của bạn được xây dựng bằng gì.

### Shopify

Trước hết, cửa hàng của bạn phải mở cho công chúng: Google không thể xác minh một cửa hàng vẫn còn yêu cầu khách nhập mật khẩu.

::process-steps
---
items:
  - title: "Sao chép thẻ HTML"
    body: "Trên màn hình xác minh của Google dành cho tài sản loại Tiền tố URL, mở “Thẻ HTML” rồi nhấn “Sao chép”. Cứ để trang này mở."
  - title: "Mở mã giao diện của bạn"
    body: "Trong trang quản trị Shopify, vào “Cửa hàng trực tuyến”. Bên cạnh giao diện (theme) của bạn, mở menu rồi chọn “Chỉnh sửa mã”."
  - title: "Dán thẻ"
    body: "Trong thư mục “Layout”, mở theme.liquid. Dán thẻ vào một dòng trống ngay bên dưới thẻ mở của phần head, rồi nhấn “Lưu”."
  - title: "Nhấn “Xác minh”"
    body: "Quay lại Search Console và nhấn “Xác minh”. Nếu Google báo lỗi, hãy chờ 15 phút rồi nhấn “Xác minh” lần nữa."
---
::

### Wix

Wix yêu cầu bạn có gói Premium và đã kết nối tên miền riêng thì trang web mới xác minh được với Google.

- **Cách nhanh:** trong bảng điều khiển Wix, mở “SEO Setup Checklist” (danh sách thiết lập SEO), hoàn thành bước đầu tiên rồi nhấn **Connect to Google** (kết nối với Google). Wix sẽ thêm trang web của bạn vào Search Console và gửi sơ đồ trang web giúp bạn, nên bạn có thể bỏ qua bước 3.
- **Làm thủ công:** trên màn hình xác minh của Google dành cho tài sản loại Tiền tố URL, mở **Thẻ HTML** rồi sao chép thẻ. Trong bảng điều khiển Wix, mở **SEO & GEO**, cuộn xuống **Tools and settings** (công cụ và cài đặt), chọn **Site Verification** (xác minh trang web), mở **Google Search Console**, dán thẻ vào rồi nhấn **Save** (lưu). Quay lại Search Console và nhấn **Xác minh**.

### WordPress

- **Cách nhanh:** cài plugin miễn phí **Site Kit by Google** (vào “Plugins”, rồi “Add New”, rồi tìm Site Kit). Mở Site Kit, nhấn **Sign in with Google** (đăng nhập bằng Google) và làm theo các bước. Plugin này sẽ chứng minh trang web là của bạn và thêm trang web vào Search Console giúp bạn.
- **Làm thủ công:** trên màn hình xác minh của Google dành cho tài sản loại Tiền tố URL, mở **Thẻ HTML** rồi sao chép thẻ. Hầu hết plugin SEO, kể cả Yoast SEO và Rank Math, đều có một ô để nhập mã xác minh của Google trong phần cài đặt. Dán vào ô đó, lưu lại, rồi nhấn **Xác minh** trong Search Console.

### Bất kỳ trang web nào khác

Nếu bạn sửa được mã của trang chủ, hãy thêm một tài sản loại Tiền tố URL và mở “Thẻ HTML”: dán thẻ vào bên trong phần head của trang chủ, xuất bản, rồi nhấn “Xác minh”.

Nếu không, hãy chọn tài sản loại Miền. Google sẽ đưa cho bạn một đoạn văn bản ngắn gọi là bản ghi TXT. Hãy đăng nhập vào công ty nơi bạn mua tên miền, thêm bản ghi đó vào phần cài đặt DNS của tên miền, rồi nhấn “Xác minh”. Google cho biết một bản ghi mới có thể mất đến hai hoặc ba ngày mới được nhận ra, nên nếu chưa được thì hôm sau hãy thử lại.

::callout{type="warning"}
Sau khi xác minh xong, hãy giữ nguyên thẻ hoặc bản ghi ở chỗ cũ. Thỉnh thoảng Google lại kiểm tra, và bạn sẽ mất quyền truy cập nếu nó không còn ở đó.
::

## Bước 3: Gửi sơ đồ trang web

Sơ đồ trang web (sitemap) là một tệp liệt kê các trang trên trang web của bạn. Gửi sơ đồ trang web nghĩa là cho Google biết tệp đó nằm ở đâu. Bạn không phải tải lên thứ gì cả.

### Tìm địa chỉ sơ đồ trang web của bạn

| Trang web của bạn được xây dựng bằng | Sơ đồ trang web thường nằm ở |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress, không có plugin SEO | `/wp-sitemap.xml` |
| WordPress, có Yoast SEO hoặc Rank Math | `/sitemap_index.xml` |
| Nền tảng khác | Thử `/sitemap.xml` trước |

Thêm phần đuôi đó vào sau địa chỉ trang web của bạn rồi mở trong trình duyệt, ví dụ `https://www.example.com/sitemap.xml`. Nếu bạn thấy một danh sách liên kết thì đó chính là sơ đồ trang web của bạn.

Vẫn chưa chắc? Hãy kiểm tra trang web của bạn bằng [công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI](/tools/robots-checker) miễn phí của chúng tôi. Khi trang web của bạn có khai báo sơ đồ trang web, kết quả sẽ hiển thị địa chỉ đó dưới mục “Sơ đồ trang web được khai báo”.

### Gửi sơ đồ trang web

::process-steps
---
items:
  - title: "Mở “Sơ đồ trang web”"
    body: "Trong Search Console, chọn “Sơ đồ trang web” trong menu bên trái, dưới mục “Lập chỉ mục”."
  - title: "Nhập địa chỉ sơ đồ trang web"
    body: "Trong ô có tên “Thêm sơ đồ trang web mới”, hãy nhập phần đuôi bạn đã tìm được, ví dụ sitemap.xml. Google tự điền sẵn phần đầu của địa chỉ cho bạn."
  - title: "Nhấn “Gửi”"
    body: "Sơ đồ trang web sẽ xuất hiện trong danh sách bên dưới. Trạng thái của nó chuyển thành “Thành công” khi Google đã đọc xong, việc này có thể mất vài ngày."
---
::

Bạn chỉ phải làm việc này một lần. Shopify, Wix và WordPress tự cập nhật sơ đồ trang web mỗi khi bạn thêm một trang, một sản phẩm hay một bài blog.

## Bước 4: Yêu cầu Google lập chỉ mục các trang quan trọng của bạn

Sơ đồ trang web cho Google biết trang web có những trang nào. Công cụ “Kiểm tra URL” cho phép bạn kiểm tra một trang và yêu cầu Google sớm ghé thăm trang đó. Hãy dùng công cụ này cho trang chủ và một vài trang quan trọng nhất, không phải cho mọi trang.

::process-steps
---
items:
  - title: "Dán địa chỉ một trang"
    body: "Dán địa chỉ đầy đủ của trang vào thanh tìm kiếm ở phía trên cùng của Search Console rồi nhấn Enter."
  - title: "Đọc kết quả"
    body: "Google trả lời “URL nằm trên Google”, hoặc “URL không nằm trên Google” kèm theo lý do."
  - title: "Nhấn “Yêu cầu lập chỉ mục”"
    body: "Google đưa trang vào hàng chờ. Google cho biết việc lập chỉ mục có thể mất đến một hoặc hai tuần, và gửi yêu cầu không có nghĩa là trang chắc chắn sẽ xuất hiện."
---
::

Hãy làm lại như vậy mỗi khi bạn xuất bản một trang mới quan trọng hoặc thay đổi nhiều ở một trang.

## Bước 5: Kết nối Search Console với PostingExpress.ai

Giờ thì bảng điều khiển đã có số liệu để đọc.

1. Trong bảng điều khiển PostingExpress.ai, nhấn **Kết nối Search Console** ở các bước thiết lập, hoặc **Kết nối** trên trang Tích hợp.
2. Chọn đúng tài khoản Google bạn đã dùng ở bước 1.
3. Trên màn hình cấp quyền của Google, giữ nguyên dấu tích ở ô Search Console rồi nhấn **Tiếp tục**.

Chúng tôi chỉ đọc số liệu của bạn. Chúng tôi không bao giờ thay đổi bất cứ điều gì trong Search Console của bạn. Nếu bạn muốn biết chúng tôi thu thập thông tin gì từ bạn, hãy [nhấp vào đây](/privacy).

**Tài sản nằm trong một tài khoản Google khác?** Hãy mở Search Console bằng tài khoản sở hữu tài sản đó, vào **Cài đặt**, rồi **Người dùng và quyền**, nhấn **Thêm người dùng** và nhập địa chỉ email của tài khoản Google mà bạn kết nối với PostingExpress.ai. Quyền “Restricted” (bị hạn chế) là đủ, vì chúng tôi chỉ đọc.

## Điều gì sẽ diễn ra sau đó

| Khi nào | Bạn thấy gì |
|---|---|
| Ngay trong ngày | Tài sản đã được tạo và đã xác minh. Các báo cáo vẫn còn trống. |
| Sau vài ngày | Những lượt nhấp và lượt hiển thị đầu tiên xuất hiện trong báo cáo Hiệu suất (Performance) của Search Console. |
| Mỗi ngày sau đó | Số liệu của Search Console thường chậm khoảng 2 ngày, nên lượt truy cập hôm nay sẽ hiện ra vào ngày kia. |
| Trong PostingExpress.ai | Trang “Trang chủ” và trang “Lượt truy cập & đối thủ” của bạn hiển thị 28 ngày gần nhất: lượt nhấp, lượt hiển thị, các lượt tìm kiếm hàng đầu và các trang hàng đầu. |

## Nếu có trục trặc

| Vấn đề | Nguyên nhân có thể | Việc cần làm |
|---|---|---|
| Xác minh không thành công | Thẻ chưa có trên trang chủ đang hoạt động, hoặc trang web còn ẩn sau mật khẩu | Xuất bản trang web, chờ 15 phút, rồi nhấn “Xác minh” lần nữa |
| Sơ đồ trang web báo “Không thể tìm nạp” | Địa chỉ bị sai, hoặc trang web đang chặn Google | Mở địa chỉ sơ đồ trang web trong trình duyệt. Nếu mở được, hãy chờ vài ngày: Google sẽ tự thử lại |
| Trang “Sơ đồ trang web” không cho bạn gửi | Bạn là người dùng của tài sản, không phải chủ sở hữu | Nhờ một chủ sở hữu gửi giúp, hoặc nhờ họ đặt bạn làm chủ sở hữu |
| PostingExpress.ai báo trang web của bạn không có trong Search Console | Bạn đã kết nối một tài khoản Google khác với tài khoản sở hữu tài sản | Kết nối lại bằng đúng tài khoản, hoặc thêm tài khoản của bạn trong mục “Người dùng và quyền” |
| Mọi thứ đã thiết lập xong nhưng số liệu vẫn bằng 0 | Trang web còn mới, hoặc Google chưa hiển thị trang web trong lượt tìm kiếm nào | Hãy chờ vài tuần và tiếp tục đăng những trang hữu ích |

## Danh sách kiểm tra thiết lập của bạn

::checklist
---
title: "Google Search Console đã thiết lập xong"
items:
  - "Trang web của tôi đã được thêm làm tài sản và hiển thị là đã xác minh."
  - "Thẻ hoặc bản ghi xác minh vẫn còn nguyên ở chỗ cũ."
  - "Sơ đồ trang web của tôi đã được gửi và có trạng thái “Thành công”."
  - "Tôi đã yêu cầu Google lập chỉ mục trang chủ và những trang quan trọng nhất của mình."
  - "Search Console đã được kết nối với PostingExpress.ai bằng cùng một tài khoản Google."
---
::

## Các bước tiếp theo

Search Console cho thấy những lượt truy cập đến từ Google. Để xem mọi lượt truy cập, kể cả những lượt do trợ lý AI đưa đến, hãy [thiết lập Google Analytics 4](/learn/google-analytics-4-setup) nữa. Để hiểu các con số có ý nghĩa gì, hãy đọc [SEO là gì?](/learn/what-is-seo). Bạn chưa dùng PostingExpress.ai? Một lần [kiểm tra trang web miễn phí](/free-check) cho thấy hiện nay Google và các trợ lý AI nhìn trang web của bạn ra sao.
