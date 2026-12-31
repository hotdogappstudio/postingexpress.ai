---
title: "Cách thiết lập Google Analytics 4, từng bước một"
description: "Tạo tài sản Google Analytics 4, thêm trang web làm luồng dữ liệu, cài thẻ trên Shopify, Wix hay WordPress, rồi kiểm tra xem lượt truy cập đã được đếm chưa."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 7
paths: ["platform:7"]
takeaways:
  - "Google Analytics 4 (GA4) là công cụ miễn phí của Google, đếm mọi lượt truy cập vào trang web của bạn và cho biết từng lượt đến từ đâu."
  - "Có 4 bước: tạo một tài sản, thêm trang web của bạn làm luồng dữ liệu web, cài thẻ Google, và kiểm tra báo cáo Thời gian thực."
  - "Analytics chỉ đếm lượt truy cập kể từ ngày thẻ được cài. Công cụ này không thể hiển thị bất cứ thứ gì từ trước đó, vì vậy hãy thiết lập sớm."
  - "Khi tạo luồng dữ liệu, hãy nhập chính xác địa chỉ trang web của bạn: PostingExpress.ai tìm tài sản của bạn dựa vào địa chỉ đó."
faq:
  - q: "Google Analytics 4 có miễn phí không?"
    a: "Có. Phiên bản tiêu chuẩn là miễn phí, và chừng đó là đủ cho một doanh nghiệp nhỏ."
  - q: "Search Console và Analytics khác nhau ở điểm nào?"
    a: "Search Console cho thấy điều xảy ra trên Google trước lượt nhấp: những lượt tìm kiếm nào đã hiển thị trang web của bạn. Analytics cho thấy điều xảy ra sau đó: mọi lượt truy cập, từ Google, mạng xã hội, trợ lý AI, email và bất kỳ nơi nào khác."
  - q: "Mã đo lường (Measurement ID) là gì?"
    a: "Đó là mã của luồng dữ liệu web của bạn. Mã này bắt đầu bằng G- và là thứ bạn dán vào Shopify, Wix hoặc một plugin WordPress để chúng gửi lượt truy cập về tài sản của bạn."
  - q: "Bao lâu thì tôi thấy lượt truy cập?"
    a: "Google cho biết việc thu thập dữ liệu có thể mất đến 30 phút mới bắt đầu. Báo cáo Thời gian thực hiển thị lượt truy cập chỉ sau vài phút, còn các báo cáo đầy đủ có thể mất 24 đến 48 giờ."
  - q: "Tôi có xem được lượt truy cập từ trước khi cài thẻ không?"
    a: "Không. Analytics bắt đầu đếm từ ngày thẻ được cài."
  - q: "PostingExpress.ai làm gì với Analytics của tôi?"
    a: "PostingExpress.ai chỉ đọc số liệu của bạn: lượt truy cập, chúng đến từ đâu, và bao nhiêu lượt đến từ các trợ lý AI như ChatGPT và Perplexity. PostingExpress.ai không bao giờ thay đổi bất cứ điều gì trong Analytics của bạn."
related: ["google-search-console-setup", "measure-ai-visibility", "what-is-seo", "seo-vs-geo"]
cta:
  text: "Bạn muốn biết hôm nay trang web của mình trông ra sao trong mắt Google và các trợ lý AI? Hãy dán liên kết của bạn vào để được kiểm tra miễn phí."
  button: "Kiểm tra trang web miễn phí"
translatedFrom: "d16e692037b40dd3"
---

**Google Analytics 4**, hay GA4, là công cụ miễn phí của Google, đếm các lượt truy cập vào trang web của bạn và cho biết từng lượt đến từ đâu: Google, mạng xã hội, một email, hay một trợ lý AI như ChatGPT. Hướng dẫn này giúp bạn bắt đầu từ con số không và thiết lập xong xuôi qua 4 bước, rồi chỉ cho bạn cách kết nối với PostingExpress.ai.

Nếu bảng điều khiển của bạn hỏi “bạn đã thiết lập Google Analytics 4 cho trang web của mình chưa?”, thì đây chính là trang bạn cần làm theo. Khi đến bước cuối cùng, hãy quay lại và nhấn “Kết nối”.

## Search Console hay Analytics: tôi cần công cụ nào?

Cả hai. Chúng trả lời những câu hỏi khác nhau, và chỉ một lần đăng nhập Google là kết nối được cả hai với PostingExpress.ai.

| | Google Search Console | Google Analytics 4 |
|---|---|---|
| **Đếm những gì** | Những lượt tìm kiếm trên Google đã hiển thị trang web của bạn | Mọi lượt truy cập vào trang web của bạn, từ bất kỳ đâu |
| **Hiển thị lượt truy cập từ trợ lý AI** | Không | Có |
| **Cần mã trên trang web của bạn** | Chỉ một lần, để chứng minh bạn là chủ sở hữu | Có, thẻ Google trên mọi trang |
| **Bắt đầu đếm từ lúc** | Khi bạn thêm trang web vào đó | Khi thẻ được cài |

Nếu bạn chưa thiết lập Search Console, hãy làm theo cả [hướng dẫn về Search Console của chúng tôi](/learn/google-search-console-setup) nữa.

## Bạn cần gì trước khi bắt đầu

| Bạn cần | Vì sao |
|---|---|
| Một tài khoản Google | Analytics gắn với một tài khoản Google. Nếu được, hãy dùng cùng tài khoản với Search Console. |
| Một trang web đã xuất bản | Thẻ đặt trên một trang web còn ẩn thì không có lượt truy cập nào để đếm. |
| Quyền vào trang quản trị trang web của bạn | Để dán Mã đo lường của bạn, hoặc để cài một plugin. |
| Địa chỉ trang web của bạn, chính xác từng ký tự | Địa chỉ này sẽ được nhập vào luồng dữ liệu ở bước 2. |

## Bước 1: Tạo một tài khoản và một tài sản

Trong Analytics, “tài khoản” (account) là doanh nghiệp của bạn, còn “tài sản” (property) là một trang web.

::process-steps
---
items:
  - title: "Mở Google Analytics"
    body: "Vào analytics.google.com và đăng nhập. Lần đầu tiên, hãy nhấn “Bắt đầu đo lường”. Nếu bạn đã có tài khoản, hãy mở “Quản trị”, nhấn “Tạo” rồi chọn “Tài sản”."
  - title: "Đặt tên cho tài khoản"
    body: "Dùng tên doanh nghiệp của bạn. Cứ để nguyên các ô chia sẻ dữ liệu, hoặc bỏ dấu tích ở những ô bạn không muốn. Bỏ qua bước này nếu bạn đã có tài khoản."
  - title: "Đặt tên cho tài sản"
    body: "Dùng tên trang web của bạn. Chọn múi giờ và đơn vị tiền tệ của bạn: các báo cáo sẽ theo múi giờ bạn chọn ở đây."
  - title: "Mô tả doanh nghiệp của bạn"
    body: "Chọn ngành nghề và quy mô doanh nghiệp, rồi chọn mục đích bạn muốn dùng Analytics. Việc này chỉ thay đổi những báo cáo Google hiển thị trước tiên."
  - title: "Nhấn “Tạo”"
    body: "Chấp nhận các điều khoản của Google. Sau đó Google sẽ yêu cầu bạn thêm một luồng dữ liệu, đó chính là bước 2."
---
::

## Bước 2: Thêm trang web của bạn làm luồng dữ liệu web

Luồng dữ liệu là nguồn gửi lượt truy cập về Analytics. Với một trang web, đó là luồng web.

::process-steps
---
items:
  - title: "Chọn “Web”"
    body: "Google đưa ra ba lựa chọn: ứng dụng iOS, ứng dụng Android và Web. Hãy chọn “Web”."
  - title: "Nhập địa chỉ trang web của bạn"
    body: "Nhập địa chỉ mà khách truy cập của bạn dùng, ví dụ www.example.com, và đặt cho luồng một cái tên, chẳng hạn “Trang web của tôi”."
  - title: "Để nguyên “Đo lường nâng cao” ở trạng thái bật"
    body: "Tính năng này tự đếm giúp bạn lượt xem trang, lượt cuộn trang và lượt nhấp vào liên kết ra bên ngoài, mà không cần thiết lập gì thêm."
  - title: "Nhấn “Tạo luồng”"
    body: "Google hiển thị chi tiết của luồng. Hãy sao chép Mã đo lường: mã này bắt đầu bằng G-."
---
::

::callout{type="warning"}
Hãy kiểm tra xem địa chỉ trong luồng dữ liệu có bị gõ sai không. PostingExpress.ai dò qua các tài sản Analytics của bạn để tìm tài sản có luồng web mang địa chỉ trang web của bạn. Nếu địa chỉ khác đi, chúng tôi không tìm ra được.
::

Sau này, để tìm lại Mã đo lường, hãy mở **Quản trị**, rồi **Luồng dữ liệu**, và nhấn vào luồng của bạn.

## Bước 3: Cài thẻ Google lên trang web của bạn

Thẻ là một đoạn mã nhỏ báo cho Analytics biết về từng lượt truy cập. Cách thêm thẻ tùy thuộc vào việc trang web của bạn được xây dựng bằng gì.

### Shopify

::process-steps
---
items:
  - title: "Cài ứng dụng Google & YouTube"
    body: "Trong Shopify App Store, tìm Google & YouTube rồi cài đặt. Đây là ứng dụng miễn phí của chính Google."
  - title: "Bắt đầu thiết lập Analytics"
    body: "Mở ứng dụng từ mục “Kênh bán hàng”. Ở phần hỏi bạn có muốn chỉ thiết lập Google Analytics 4 hay không, nhấn “Get started” (bắt đầu)."
  - title: "Chọn tài sản của bạn"
    body: "Đăng nhập bằng tài khoản Google ở bước 1, chọn tài sản của bạn trong danh sách, nhấn “Connect” (kết nối) rồi “Confirm” (xác nhận)."
---
::

Cửa hàng của bạn phải mở cho công chúng: Shopify cho biết Analytics không thể đếm lượt truy cập khi cửa hàng còn ở chế độ riêng tư (private mode).

### Wix

Wix yêu cầu bạn có gói Premium và đã kết nối tên miền riêng thì mới gửi được lượt truy cập về Analytics.

::process-steps
---
items:
  - title: "Mở Marketing Integrations"
    body: "Trong bảng điều khiển Wix, vào “Settings” (cài đặt) rồi chọn “Marketing Integrations” (tích hợp tiếp thị)."
  - title: "Kết nối Google Tag"
    body: "Nhấn “Connect” (kết nối) bên dưới Google Tag, rồi nhấn “Add Google Tag ID” (thêm ID thẻ Google)."
  - title: "Dán Mã đo lường của bạn"
    body: "Dán mã G- ở bước 2 vào, không có dấu cách phía trước, rồi nhấn “Save” (lưu)."
---
::

### WordPress

- **Cách nhanh:** cài plugin miễn phí **Site Kit by Google** (vào “Plugins”, rồi “Add New”, rồi tìm Site Kit). Trong lúc thiết lập, hãy đánh dấu vào ô kết nối Google Analytics rồi chọn tài sản của bạn. Nếu Site Kit đã được thiết lập từ trước, hãy mở **Site Kit**, rồi **Settings**, rồi **Connect More Services** (kết nối thêm dịch vụ).
- **Bằng một plugin khác:** nhiều plugin SEO và plugin phân tích có một ô để nhập Mã đo lường. Dán mã `G-` vào đó rồi lưu lại.

Chỉ dùng một cách thôi. Hai thẻ trên cùng một trang web sẽ đếm mỗi lượt truy cập thành hai lần.

### Bất kỳ trang web nào khác

Trong Analytics, mở **Quản trị**, rồi **Luồng dữ liệu**, nhấn vào luồng của bạn, rồi **Xem hướng dẫn về thẻ** và **Cài đặt thủ công**. Sao chép toàn bộ đoạn mã và dán ngay sau thẻ mở của phần head trên mọi trang của trang web. Nếu bạn không tự sửa mã được, hãy gửi phần hướng dẫn đó cho người đã làm trang web cho bạn.

## Bước 4: Kiểm tra xem thẻ đã hoạt động chưa

1. Mở trang web của bạn trong một tab khác hoặc trên điện thoại, rồi bấm xem qua hai, ba trang.
2. Trong Analytics, mở **Báo cáo**, rồi **Thời gian thực**.
3. Trong vòng vài phút, bạn sẽ thấy ít nhất một khách truy cập: đó chính là bạn.

Google cho biết sau khi cài thẻ, việc thu thập dữ liệu có thể mất đến 30 phút mới bắt đầu, vì vậy hãy chờ một chút, đừng vội lo.

::callout{type="tip"}
Nếu trang web của bạn hiện thông báo cookie, khách truy cập không bấm chấp nhận thường sẽ không được đếm. Khi đó Analytics sẽ hiển thị ít lượt truy cập hơn con số thực tế. Điều đó là bình thường.
::

## Bước 5: Kết nối Analytics với PostingExpress.ai

1. Trong bảng điều khiển PostingExpress.ai, nhấn **Kết nối Analytics** ở các bước thiết lập, hoặc **Kết nối** trên trang Tích hợp.
2. Chọn đúng tài khoản Google bạn đã dùng ở bước 1.
3. Trên màn hình cấp quyền của Google, giữ nguyên dấu tích ở ô Analytics rồi nhấn **Tiếp tục**.

Đây cũng chính là lần đăng nhập Google của Search Console, nên nếu bạn giữ dấu tích ở cả hai ô, một lần đăng nhập kết nối được cả hai. Chúng tôi chỉ đọc số liệu của bạn. Chúng tôi không bao giờ thay đổi bất cứ điều gì trong Analytics của bạn.

**Tài sản nằm trong một tài khoản Google khác?** Hãy mở Analytics bằng tài khoản sở hữu tài sản đó, vào **Quản trị**, rồi **Quản lý quyền truy cập vào tài sản**, thêm địa chỉ email của tài khoản Google mà bạn kết nối với PostingExpress.ai, và cấp cho tài khoản đó vai trò **Người xem**. Vai trò Người xem là đủ, vì chúng tôi chỉ đọc.

## Điều gì sẽ diễn ra sau đó

| Khi nào | Bạn thấy gì |
|---|---|
| Trong vòng 30 phút | Lượt truy cập của chính bạn trong báo cáo Thời gian thực. |
| Sau 24 đến 48 giờ | Ngày đầy đủ đầu tiên trong các báo cáo tiêu chuẩn của Analytics. |
| Trong PostingExpress.ai | Trang “Lượt truy cập & đối thủ” của bạn hiển thị 28 ngày gần nhất: mọi lượt truy cập, chúng đến từ đâu, và bao nhiêu lượt đến từ trợ lý AI. |
| Không bao giờ | Những lượt truy cập từ trước khi thẻ được cài. |

## Nếu có trục trặc

| Vấn đề | Nguyên nhân có thể | Việc cần làm |
|---|---|---|
| Báo cáo Thời gian thực không thấy ai | Thẻ chưa có trên trang web đang hoạt động, hoặc bạn đã từ chối thông báo cookie | Kiểm tra lại bước 3, chấp nhận cookie trong lượt truy cập của chính bạn, chờ 30 phút |
| Mỗi lượt truy cập bị đếm hai lần | Thẻ đã được thêm ở hai chỗ | Giữ một thẻ, gỡ thẻ còn lại |
| PostingExpress.ai không tìm thấy tài sản nào cho trang web của bạn | Luồng dữ liệu có địa chỉ khác, hoặc tài sản nằm trong một tài khoản Google khác | Sửa địa chỉ trong “Quản trị”, rồi “Luồng dữ liệu”, hoặc thêm tài khoản của bạn với vai trò Người xem |
| Số liệu thấp hơn nhiều so với bạn nghĩ | Khách truy cập từ chối cookie thì không được đếm | Không cần làm gì: hãy so tháng này với tháng khác, đừng so với công cụ khác |

## Danh sách kiểm tra thiết lập của bạn

::checklist
---
title: "Google Analytics 4 đã thiết lập xong"
items:
  - "Tôi có một tài khoản Analytics và một tài sản cho trang web của mình."
  - "Luồng dữ liệu web có địa chỉ chính xác của trang web tôi."
  - "Thẻ Google được cài một lần, trên mọi trang."
  - "Tôi đã thấy lượt truy cập của chính mình trong báo cáo Thời gian thực."
  - "Analytics đã được kết nối với PostingExpress.ai bằng cùng một tài khoản Google."
---
::

## Các bước tiếp theo

Khi đã kết nối cả hai công cụ, bảng điều khiển của bạn cho thấy mọi người tìm kiếm gì và họ làm gì khi vào trang web. Để theo dõi các trợ lý AI nhắc tên doanh nghiệp của bạn thường xuyên đến mức nào, điều mà Analytics không thấy được, hãy đọc [cách đo độ hiển thị trên AI của bạn](/learn/measure-ai-visibility). Bạn chưa dùng PostingExpress.ai? Hãy xem bảng điều khiển và báo cáo trông như thế nào trong [báo cáo SEO và GEO mẫu](/results).
