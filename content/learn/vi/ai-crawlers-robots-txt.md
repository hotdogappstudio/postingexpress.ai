---
title: "Trình thu thập dữ liệu AI và robots.txt: cho phép hay chặn?"
description: "Bảng tra cứu GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended và các bot khác: mỗi bot làm gì, kèm quy tắc robots.txt chép sẵn để dùng."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "Các công ty AI chạy những trình thu thập dữ liệu khác nhau cho những việc khác nhau: tìm nguồn để trích dẫn trong câu trả lời, tải một trang theo yêu cầu của người dùng, và thu thập dữ liệu để huấn luyện mô hình. Bạn có thể cho phép hoặc chặn riêng từng loại."
  - "Nếu muốn được đề xuất, đừng chặn các trình thu thập dữ liệu phục vụ câu trả lời và tìm kiếm (ví dụ OAI-SearchBot, Claude-SearchBot, PerplexityBot) cũng như các trình thu thập dữ liệu tìm kiếm thông thường (Googlebot, Bingbot)."
  - "Chặn một trình thu thập dữ liệu huấn luyện như GPTBot, ClaudeBot hay Google-Extended là một quyết định riêng, và tự nó không loại bạn khỏi câu trả lời của AI hay khỏi Google Search."
  - "robots.txt là một lời yêu cầu, không phải ổ khóa. Hãy kiểm tra kết quả bằng công cụ kiểm tra miễn phí, và kiểm tra cả tường lửa hoặc CDN của bạn."
faq:
  - q: "Nếu tôi chặn GPTBot, ChatGPT có ngừng đề xuất tôi không?"
    a: "OpenAI cho biết các thiết lập cho từng trình thu thập dữ liệu của họ độc lập với nhau. GPTBot liên quan đến dữ liệu huấn luyện, còn OAI-SearchBot được dùng để đưa các trang web vào tìm kiếm của ChatGPT. Chỉ chặn GPTBot thì lẽ ra không loại bạn khỏi các câu trả lời có tìm kiếm, nhưng hãy xác nhận lại trong tài liệu hiện hành của OpenAI."
  - q: "Chặn Google-Extended có làm giảm thứ hạng của tôi trên Google không?"
    a: "Không. Google mô tả Google-Extended là một cơ chế kiểm soát việc nội dung có được dùng cho Gemini và một số mục đích AI nhất định hay không. Google Search và AI Overviews dựa vào Googlebot."
  - q: "Có phải mọi trình thu thập dữ liệu đều tuân theo robots.txt không?"
    a: "Các trình thu thập dữ liệu có uy tín thì có, nhưng việc tuân thủ là tự nguyện. Các trình tải trang do người dùng kích hoạt (khi một người yêu cầu trợ lý mở một trang) có thể được một số đơn vị vận hành xử lý theo cách khác. Hãy dùng quy tắc tường lửa hoặc máy chủ nếu bạn cần chặn bắt buộc."
  - q: "Tệp robots.txt đặt ở đâu?"
    a: "Ở thư mục gốc của tên miền: https://yourdomain.com/robots.txt. Mỗi tên miền phụ cần một tệp riêng."
  - q: "Tôi kiểm tra tệp này bằng cách nào?"
    a: "Hãy dùng công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI miễn phí của chúng tôi; công cụ đọc tệp của bạn theo các quy tắc robots.txt tiêu chuẩn và hiển thị trạng thái của từng bot."
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "Bạn chưa chắc robots.txt của mình đang cho phép những gì? Hãy kiểm tra trong vài giây bằng công cụ kiểm tra trình thu thập dữ liệu AI miễn phí."
  button: "Mở công cụ kiểm tra miễn phí"
  to: "/tools/robots-checker"
translatedFrom: "5f1c354260ff169d"
---

**robots.txt** là một tệp văn bản thuần đặt ở thư mục gốc của trang web, cho các trình thu thập dữ liệu biết chúng được phép tải những phần nào của trang web. Với độ hiển thị trên AI, tệp này quan trọng theo một cách mới: một số trình thu thập dữ liệu AI tìm nguồn để trích dẫn trong câu trả lời, và nếu bạn chặn chúng, khả năng bạn được nêu tên sẽ thấp hơn nhiều.

::callout{type="tip" title="Kiểm tra tệp của bạn trước"}
Hãy dùng [công cụ kiểm tra robots.txt cho trình thu thập dữ liệu AI miễn phí](/tools/robots-checker) để xem ngay lúc này những bot nào dưới đây truy cập được trang chủ của bạn.
::

## Ba công việc của trình thu thập dữ liệu AI

| Công việc | Điều diễn ra | Nếu chặn thì |
|---|---|---|
| **Tìm kiếm và câu trả lời** | Trình thu thập dữ liệu lập chỉ mục các trang để trợ lý có thể tìm và trích dẫn chúng | Khả năng bạn được trích dẫn trong câu trả lời của trợ lý đó thấp hơn nhiều |
| **Tải trang theo yêu cầu của người dùng** | Một người yêu cầu trợ lý mở một trang, và một trình tải trang truy cập trang đó | Trợ lý có thể không đọc được trang của bạn khi được yêu cầu |
| **Huấn luyện** | Nội dung được thu thập để xây dựng hoặc cải thiện mô hình | Nội dung của bạn không được dùng để huấn luyện (bởi những trình thu thập dữ liệu tuân theo quy tắc) |

## Bảng tra cứu các trình thu thập dữ liệu AI và tìm kiếm

Tên gọi và hành vi được ghi theo tài liệu của từng đơn vị vận hành tại thời điểm viết bài. Hãy xác nhận trên trang của đơn vị vận hành trước khi dựa vào chúng, vì chúng có thay đổi.

| Mã user-agent | Đơn vị vận hành | Công việc | Nếu mục tiêu của bạn là được đề xuất |
|---|---|---|---|
| `Googlebot` | Google | Thu thập dữ liệu (crawl) cho tìm kiếm, cũng là nguồn cho AI Overviews | Cho phép |
| `Bingbot` | Microsoft | Tìm kiếm Bing, nơi cung cấp dữ liệu cho Copilot | Cho phép |
| `OAI-SearchBot` | OpenAI | Đưa các trang web vào tìm kiếm của ChatGPT | Cho phép |
| `ChatGPT-User` | OpenAI | Tải một trang khi người dùng ChatGPT yêu cầu | Cho phép |
| `GPTBot` | OpenAI | Thu thập dữ liệu huấn luyện | Tùy bạn chọn |
| `Claude-SearchBot` | Anthropic | Cải thiện kết quả tìm kiếm của Claude | Cho phép |
| `Claude-User` | Anthropic | Tải một trang khi người dùng Claude yêu cầu | Cho phép |
| `ClaudeBot` | Anthropic | Thu thập dữ liệu huấn luyện | Tùy bạn chọn |
| `PerplexityBot` | Perplexity | Lập chỉ mục các trang mà Perplexity có thể trích dẫn | Cho phép |
| `Perplexity-User` | Perplexity | Tải một trang khi người dùng yêu cầu | Cho phép |
| `Google-Extended` | Google | Mã kiểm soát: việc dùng nội dung cho Gemini và một số mục đích AI nhất định | Tùy bạn chọn (không ảnh hưởng đến Search) |
| `Applebot-Extended` | Apple | Mã kiểm soát: việc dùng nội dung cho các mô hình AI của Apple | Tùy bạn chọn |
| `CCBot` | Common Crawl | Bộ dữ liệu web công khai được dùng rộng rãi để huấn luyện mô hình | Tùy bạn chọn |
| `Meta-ExternalAgent` | Meta | Thu thập nội dung cho các mô hình Meta AI | Tùy bạn chọn |
| `Bytespider` | ByteDance | Thu thập nội dung cho các sản phẩm AI của ByteDance | Tùy bạn chọn |
| `Amazonbot` | Amazon | Alexa và các câu trả lời AI của Amazon | Cho phép nếu phù hợp |

## Quy tắc để sao chép và dán cho ba mục tiêu phổ biến

### Mục tiêu 1: hiển thị ở mọi nơi (và cho phép huấn luyện)

Đây cũng là kết quả khi bạn hoàn toàn không có robots.txt. Hãy tiếp tục chặn các khu vực riêng tư.

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### Mục tiêu 2: được trích dẫn trong câu trả lời của AI, nhưng từ chối việc huấn luyện mô hình

```text
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

Các trình thu thập dữ liệu phục vụ tìm kiếm và câu trả lời (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot và các bot khác) không được nêu tên, nên chúng tuân theo các quy tắc `*` và có thể đọc các trang công khai của bạn.

### Mục tiêu 3: chặn mọi trình thu thập dữ liệu AI

Chỉ chọn cách này nếu bạn không muốn bất kỳ sản phẩm AI nào dùng hoặc trích dẫn nội dung của mình, và chấp nhận rằng nhiều khả năng bạn sẽ không được đề xuất.

```text
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: CCBot
Disallow: /
```

## Lựa chọn nào phù hợp với doanh nghiệp của bạn?

| Loại hình doanh nghiệp | Lựa chọn thường gặp | Lý do |
|---|---|---|
| Doanh nghiệp địa phương, cửa hàng, nhà hàng, phòng khám | Mục tiêu 1 hoặc 2 | Bạn muốn được tìm thấy và được đề xuất |
| Cửa hàng trực tuyến | Mục tiêu 1 hoặc 2 | Thông tin sản phẩm trong câu trả lời của AI có thể mang lại người mua |
| Đơn vị xuất bản có nội dung trả phí | Mục tiêu 2 hoặc 3 | Bảo vệ giá trị nội dung; cân nhắc cái giá về độ hiển thị |
| Trang web riêng tư hoặc chỉ dành cho thành viên | Mục tiêu 3 kèm đăng nhập | Giữ nội dung ngoài các chỉ mục công khai |

## Những con số đằng sau robots.txt

Google ghi rõ trong tài liệu các giới hạn chính xác về cách họ đọc tệp này. Các trình thu thập dữ liệu khác có thể khác, nhưng đây là mốc tham chiếu an toàn.

::stat-row
---
items:
  - value: "500 KiB"
    label: "Kích thước robots.txt tối đa mà Google đọc. Các quy tắc nằm sau mốc đó bị bỏ qua."
    source: "Google Search Central, đặc tả robots.txt"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24 giờ"
    label: "Khoảng thời gian Google thường lưu robots.txt của bạn trong bộ nhớ đệm, nên một thay đổi có thể mất đến một ngày mới được nhận ra."
    source: "Google Search Central, đặc tả robots.txt"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50.000 URL"
    label: "Mức tối đa cho mỗi tệp sơ đồ trang web (sitemap), hoặc 50 MB khi chưa nén. Trang web lớn hơn thì dùng nhiều sơ đồ trang web."
    source: "Google Search Central, tạo sơ đồ trang web"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## Điều gì xảy ra khi robots.txt bị thiếu hoặc bị lỗi

Cách tệp được máy chủ trả về cũng quan trọng không kém nội dung của nó. Dưới đây là cách Google xử lý từng loại phản hồi; các trình thu thập dữ liệu khác thì mỗi bên một khác, vì vậy hãy thử với những bot mà bạn quan tâm.

| Máy chủ của bạn trả về gì cho /robots.txt | Google làm gì | Rủi ro với bạn |
|---|---|---|
| **200 kèm quy tắc** | Tuân theo các quy tắc | Không có nếu các quy tắc đúng |
| **404 hoặc mã 4xx khác (trừ 429)** | Coi như không có tệp: không có hạn chế nào | Mọi thứ đều có thể bị thu thập dữ liệu, kể cả các khu vực riêng tư |
| **Chuyển hướng** (tối đa năm bước) | Đi theo các chuyển hướng; quá mức đó thì coi như 404 | Một vòng lặp chuyển hướng âm thầm xóa bỏ các quy tắc của bạn |
| **5xx hoặc 429** | Tạm dừng thu thập dữ liệu tối đa 12 giờ, sau đó dùng bản hợp lệ gần nhất trong tối đa 30 ngày | Một máy chủ bị lỗi có thể làm đình trệ việc thu thập dữ liệu của cả trang web |
| **Hết thời gian chờ hoặc lỗi DNS** | Thường ngừng thu thập dữ liệu cho đến khi được khắc phục | Cả việc thu thập dữ liệu lẫn trích dẫn của AI đều dừng lại |

## Chỉnh sửa ở đâu trên các nền tảng phổ biến

Các menu có thay đổi, vì vậy hãy tìm tên gọi hiện tại trong trang trợ giúp của nền tảng bạn dùng.

| Nền tảng | Nơi robots.txt thường nằm | Cái bẫy thường gặp |
|---|---|---|
| **WordPress** | Một tệp ảo được chỉnh sửa qua plugin SEO của bạn, hoặc một tệp thật ở thư mục gốc của trang web | Một thiết lập bảo mật hoặc quyền riêng tư yêu cầu trình thu thập dữ liệu tránh toàn bộ trang web |
| **Shopify** | Một tệp được tạo tự động mà bạn có thể tùy chỉnh bằng một tệp mẫu | Tưởng rằng không thể chỉnh sửa, hoặc làm hỏng các quy tắc mặc định khi chỉnh sửa |
| **Wix** | Chỉnh sửa được trong khu vực công cụ SEO của bảng điều khiển | Để quên một thiết lập dành cho bản chạy thử (staging) hoặc “ẩn khỏi tìm kiếm” đang bật |
| **Squarespace** | Được tạo tự động, chỉ chỉnh sửa được ở mức hạn chế | Bấm nhầm nút bật tắt độ hiển thị trên tìm kiếm của toàn trang web |
| **Trang web tự xây dựng hoặc hosting riêng** | Một tệp văn bản ở thư mục gốc của trang web | Tải tệp lên một thư mục con, nơi trình thu thập dữ liệu sẽ không tìm đến |
| **Cloudflare hoặc CDN khác** | Không nằm trong robots.txt: nằm trong phần thiết lập bot hoặc trình thu thập dữ liệu AI | Tính năng chặn bot AI bằng một cú nhấp, ghi đè lên những gì robots.txt cho phép |

## Các sai lầm xếp theo mức độ thiệt hại

Đây là bảng xếp hạng của ban biên tập chúng tôi về mức độ tốn kém của từng sai lầm đối với một doanh nghiệp muốn được tìm thấy.

::ranking-table
---
title: "Sai lầm về robots.txt và trình thu thập dữ liệu (nhận định của ban biên tập)"
scoreLabel: "Thiệt hại"
headers: ["Mức độ phổ biến", "Mức độ dễ phát hiện"]
rows:
  - name: "Lệnh Disallow: / cho toàn trang web còn sót lại từ giai đoạn phát triển hoặc chạy thử"
    score: 98
    cells: ["Phổ biến", "Dễ, nhờ công cụ kiểm tra"]
  - name: "CDN hoặc tường lửa chặn bot AI và bot lạ"
    score: 90
    cells: ["Phổ biến", "Khó: không thấy được trong robots.txt"]
  - name: "Chặn trình thu thập dữ liệu tìm kiếm (OAI-SearchBot, PerplexityBot) trong khi chỉ định chặn việc huấn luyện"
    score: 84
    cells: ["Phổ biến", "Dễ, nhờ công cụ kiểm tra"]
  - name: "Lỗi máy chủ hoặc vòng lặp chuyển hướng ở /robots.txt"
    score: 78
    cells: ["Thỉnh thoảng", "Trung bình"]
  - name: "Quy tắc đặt nhầm vào tệp của tên miền phụ khác"
    score: 62
    cells: ["Thỉnh thoảng", "Trung bình"]
  - name: "Tệp lớn hơn 500 KiB, nên các quy tắc ở cuối bị bỏ qua"
    score: 40
    cells: ["Hiếm", "Trung bình"]
---
::

## Những quy tắc dễ gây nhầm lẫn

1. **Mỗi user-agent một nhóm.** Một bot tuân theo nhóm cụ thể nhất có nêu tên nó. Nếu `GPTBot` có nhóm riêng, các quy tắc `*` không còn áp dụng cho nó nữa.
2. **Thứ tự quy tắc không quyết định.** Quy tắc khớp dài nhất sẽ thắng, và nếu ngang nhau thì `Allow` thắng.
3. **Một dòng `Disallow:` để trống cho phép mọi thứ.** `Disallow: /` chặn mọi thứ.
4. **Mỗi tên miền phụ cần một tệp riêng.** `shop.yourdomain.com/robots.txt` là một tệp riêng biệt.
5. **Đừng dựa vào robots.txt để bảo mật.** Các trang bị robots.txt chặn vẫn có thể được liên kết đến và được mọi người nhìn thấy.
6. **robots.txt chặn việc thu thập dữ liệu, không chặn việc lập chỉ mục.** Để giữ một trang không xuất hiện trong kết quả tìm kiếm, hãy dùng quy tắc `noindex` trên một trang mà trình thu thập dữ liệu truy cập được.

## Nơi khác khiến bot bị chặn: tường lửa hoặc CDN của bạn

Nhiều trang web chặn bot AI mà không cần đến quy tắc robots.txt nào. Plugin bảo mật, tường lửa ứng dụng web và CDN có thể yêu cầu xác minh hoặc từ chối các bot lạ, và một số CDN có tính năng chặn bot AI bằng một cú nhấp, có thể được bật mặc định cho các trang web mới. Nếu công cụ kiểm tra báo “Được phép” nhưng trợ lý vẫn không đọc được trang của bạn, hãy xem:

- Phần thiết lập bot hoặc trình thu thập dữ liệu AI của CDN hay tường lửa.
- Các plugin bảo mật WordPress có tính năng chống bot.
- Giới hạn tần suất truy cập hoặc chặn theo quốc gia ở cấp hosting.

## Xác minh rằng mọi thứ đã hoạt động

::process-steps
---
title: "Kiểm tra qua bốn bước"
items:
  - title: "Mở robots.txt của bạn"
    body: "Truy cập https://yourdomain.com/robots.txt bằng trình duyệt và đọc nội dung. Nếu bạn thấy một trang HTML thì tệp này đang thiếu."
  - title: "Chạy công cụ kiểm tra"
    body: "Dùng công cụ kiểm tra trình thu thập dữ liệu AI miễn phí để xem trạng thái của từng bot đối với trang chủ của bạn."
  - title: "Kiểm tra nhật ký máy chủ"
    body: "Tìm tên các trình thu thập dữ liệu trong nhật ký để xác nhận chúng có ghé thăm và nhận được phản hồi bình thường."
  - title: "Thử với một trợ lý"
    body: "Nhờ một trợ lý có tìm kiếm tóm tắt một trang trên trang web của bạn và xem nó có đọc được không."
---
::

## Các bước tiếp theo

Hãy đọc [giải thích về llms.txt](/learn/llms-txt-explained) để biết về tệp còn lại mà mọi người hay hỏi, và [trợ lý AI chọn ai để đề xuất như thế nào](/learn/how-ai-assistants-choose-who-to-recommend) để có cái nhìn toàn cảnh. Công cụ kiểm tra chỉ đọc một tệp. Một lần [kiểm tra trang web miễn phí](/free-check) còn cho thấy những trình thu thập dữ liệu AI nào đọc được trang web của bạn, cùng với các vấn đề kỹ thuật khác của trang web.
