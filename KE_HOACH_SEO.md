# Kế hoạch SEO LENEP trong 90 ngày

## Mục tiêu và phạm vi

Ưu tiên người dùng tiếng Việt có mẫu Google Docs và cần điền dữ liệu lặp lại. Đề xuất lấy số người đến từ tìm kiếm tự nhiên rồi xuất thành công tài liệu đầu tiên trong 7 ngày làm chỉ số kinh doanh chính. Tách hai nhu cầu để đánh giá chất lượng lượt truy cập: người xử lý từng tài liệu và nhóm vận hành có nhu cầu xuất hàng loạt. Thời gian tính từ tuần khởi động. Vai trò bên dưới là phân công đề xuất.

## Điểm xuất phát ngày 02/12/2026

| Bằng chứng | Ý nghĩa đối với kế hoạch |
|---|---|
| Kiểm tra HTTP tại lenep.svg-2m.com cho thấy trang chủ, bảng giá và hướng dẫn trả 200, mỗi trang khai báo canonical đúng URL. robots.txt và sitemap.xml trả 200. Một đường dẫn giả trả 404. | Giữ cơ chế phục vụ HTML công khai hiện có. Dùng các kết quả này làm mốc kiểm tra sau phát hành. |
| Sitemap thực tế có 7 URL. Danh sách trong mã gồm trang chủ, bảng giá, hướng dẫn, hỗ trợ và ba trang chính sách. | Khoảng trống nội dung nằm ở các hướng dẫn theo tác vụ. Mỗi bài mới cần một URL truy cập trực tiếp được và liên kết từ trang hướng dẫn. |
| /gioi-thieu trả 200 với canonical về trang chủ. Footer React vẫn liên kết tới /gioi-thieu. | Đổi liên kết nội bộ tới URL chính. Nếu hai đường dẫn tiếp tục phục vụ cùng nội dung, xem xét chuyển hướng 301 cho bí danh, kiểm tra cả liên kết cũ. |
| Máy chủ tạo H1, nội dung, liên kết và metadata. React quản lý phần hiển thị sau khi tải. Trang đăng nhập vừa có noindex vừa bị chặn trong robots.txt theo mã nguồn. | So sánh HTML ban đầu với DOM sau điều hướng. Xác minh Google có đọc được noindex trên trang đăng nhập công khai. Các vùng dữ liệu tài khoản vẫn cần kiểm soát truy cập phía máy chủ. |
| Ba kiểm thử trong tests/seo.test.ts và tests/public-routes.test.ts đạt. | Các kiểm thử này xác nhận logic cục bộ. Số URL Google đã lập chỉ mục, truy vấn, chuyển đổi và tốc độ thực tế còn chờ đo. |

## Lộ trình và trách nhiệm

| Thời gian | Ưu tiên và phụ trách | Bàn giao và điều kiện hoàn thành |
|---|---|---|
| Tuần 1 | P0 · Người quản lý website và kỹ thuật | Xác minh đúng website trong Search Console, gửi sitemap, xuất số liệu 28 ngày gần nhất theo trang, truy vấn, thiết bị và quốc gia. Ghi ngày bắt đầu nếu thuộc tính mới chưa có dữ liệu. Kiểm tra URL Inspection cho trang chủ, hướng dẫn, bảng giá và đăng nhập. |
| Tuần 1–2 | P0 · Kỹ thuật và phụ trách sản phẩm | Kiểm tra đường đi từ tìm kiếm đến dùng thử. Ghi nhận mở demo, hoàn tất demo, đăng ký thành công và xuất lần đầu thành công. Chạy thử bằng tài khoản và tài liệu giả, đối chiếu một lượt xuất với kết quả thực tế. |
| Tuần 2–3 | P1 · Kỹ thuật web | Rà đường dẫn chính, chỉ thị lập chỉ mục và metadata khi tải trực tiếp hoặc chuyển trang. Đo tốc độ di động trước khi chọn hạng mục sửa. Nghiệm thu theo các bước 2–4 bên dưới. |
| Tuần 3–6 | P1 · Nội dung và người am hiểu sản phẩm | Cập nhật trang chủ, trang hướng dẫn, bảng giá. Xuất bản lần lượt bài xuất lô và bài điền hợp đồng. Chạy lại từng hướng dẫn bằng dữ liệu giả và kiểm tra nút dẫn tới demo trên điện thoại. |
| Tuần 7–9 | P2 · Nội dung và kỹ thuật | Dùng truy vấn và phản hồi hỗ trợ để quyết định bài thứ ba. Bổ sung ví dụ hoặc sửa bước có nhiều người bỏ dở. Kiểm tra URL mới trong Search Console sau khi Google thu thập lại. |
| Tuần 10–13 | P2 · Phụ trách tăng trưởng và sản phẩm | So sánh hai cửa sổ 28 ngày theo nhóm trang và tuổi bài. Chọn cụ thể một trang cần mở rộng, một điểm rơi chuyển đổi cần sửa và một chủ đề tiếp theo có bằng chứng. |

## Bản đồ nhu cầu tìm kiếm và lịch nội dung

Các cụm bên dưới là giả thuyết tiếng Việt. Tuần đầu, đối chiếu truy vấn Search Console và xem kết quả tìm kiếm tại Việt Nam cho từng cụm. Ghi loại trang xuất hiện, câu hỏi chưa được giải đáp và mức khớp với tính năng LENEP. Ưu tiên chủ đề có nhu cầu rõ và có thể minh họa trọn quy trình. Khi dữ liệu ít, dùng câu hỏi hỗ trợ đã tổng hợp và ẩn danh để chọn bài thử.

| Trang và thời điểm | Ý định và tiêu đề đề xuất | Nội dung cần có và hành động tiếp theo |
|---|---|---|
| / · tuần 3 | Tìm công cụ. “Điền mẫu Google Docs tự động, giữ nguyên định dạng · LENEP” | Ví dụ một trường được thay trên bản sao, hai đường đi cho xuất đơn và xuất lô, nút đến demo. |
| /huong-dan · tuần 3 | Học cách sử dụng. “Cách điền mẫu Google Docs bằng LENEP” | Giữ demo sẵn có. Cho người đọc chọn “Tôi có một tài liệu” hoặc “Tôi có một bảng dữ liệu”, liên kết tới bài tương ứng. |
| /bang-gia · tuần 3 | Cân nhắc dùng thử hoặc nâng cấp. “Bảng giá LENEP cho xuất từng tài liệu và xuất hàng loạt” | Ví dụ cách tính lượt cho một lô thành công, mức phí và trạng thái mở bán lấy từ cấu hình hiện hành. Dẫn tới dùng thử và chính sách hoàn tiền. |
| /huong-dan/tao-google-docs-tu-google-sheets · tuần 4 | “Tạo nhiều Google Docs từ Google Sheets” | Bảng giả có ba dòng, ánh xạ cột vào mẫu, xem trước, xuất và đối chiếu ba bản sao. Giải thích quyền theo tệp, gói hỗ trợ và cách dùng CSV trong cùng bài. Dẫn đến demo lô và bảng giá. |
| /huong-dan/dien-mau-hop-dong-google-docs · tuần 6 | “Điền mẫu hợp đồng Google Docs” | Một hợp đồng giả có tên, ngày và số tiền. Minh họa đánh dấu, xem trước, tạo một bản sao, kiểm tra bảng và kiểu chữ. Dẫn tới demo rồi đăng ký. |
| /huong-dan/doc-so-tien-thanh-chu · tuần 8 nếu có nhu cầu | “Đọc số tiền thành chữ trong mẫu Google Docs” | Ví dụ đầu vào, kết quả Việt/Anh đã kiểm tra trong ứng dụng và cách cập nhật trường khi số tiền đổi. Nếu người tìm chủ yếu cần máy đổi số tức thời, giữ ví dụ trong bài hợp đồng và chọn nhu cầu sát sản phẩm hơn. |

Ba đường dẫn con là đề xuất mới. Mỗi bài dùng một tiêu đề trang, H1 mô tả việc cần làm, đoạn mở đầu nêu kết quả, ví dụ người đọc làm lại được và mô tả tìm kiếm riêng. Ví dụ mô tả cho bài xuất lô: “Dùng ba dòng dữ liệu Google Sheets để điền một mẫu Google Docs. Xem cách ghép cột, kiểm tra bản xem trước và tạo bản sao cho từng dòng.” Liên kết hai chiều giữa trang hướng dẫn và bài con bằng tên tác vụ. Dùng ảnh từ tài liệu giả, thêm chú thích cho bước khó và văn bản thay thế cho ảnh mang thông tin. Sau khi bài được duyệt, người phụ trách hỗ trợ có thể dẫn đúng bài khi trả lời câu hỏi tương ứng.

## Các quyết định kỹ thuật

1. Bổ sung đường dẫn trong src/web/public-routes.ts, nội dung tại src/web/public-pages.tsx và HTML máy chủ tại src/server/seo.ts. Kiểm tra vòng đăng ký route trong src/server/main.ts. Dùng chung dữ liệu tiêu đề, mô tả và nội dung cốt lõi để hai bản hiển thị nhất quán. Bổ sung kiểm thử cho mỗi loại trang mới.
2. Thử tải trực tiếp và đi theo luồng đăng nhập → hướng dẫn → bảng giá bằng nút điều hướng và nút quay lại. Kiểm tra title, description, canonical, robots và Open Graph sau mỗi lần chuyển trang. Đặc biệt kiểm tra trường hợp trang đầu tiên thiếu canonical hoặc mang noindex.
3. Với /dang-nhap và biến thể tham số, cho phép crawler đọc trang nếu dùng noindex làm cơ chế loại trừ. Đối chiếu quy tắc robots và kiểm thử đang kỳ vọng Disallow trước khi sửa. Giữ xác thực cho API, tài liệu và quản trị. Gộp tín hiệu URL về HTTPS và canonical nhất quán giữa HTML, sitemap và liên kết nội bộ.
4. Đo trang chủ, hướng dẫn và bảng giá trên di động. Chạy Lighthouse ba lần cùng cấu hình, lưu trung vị và phần tử gây LCP. Chỉ tách mã demo hoặc mã ứng dụng khỏi trang công khai khi phân tích tải trang cho thấy chúng gây chậm. Mục tiêu dữ liệu người dùng thực ở phân vị 75 là LCP ≤ 2,5 giây, INP ≤ 200 ms và CLS ≤ 0,1. Khi thiếu dữ liệu thực, ghi riêng kết quả phòng thí nghiệm. [Web Vitals](https://web.dev/articles/vitals)
5. Ưu tiên URL tiếng Việt trong 90 ngày đầu. Xem xét URL tiếng Anh riêng và hreflang hai chiều khi có nhu cầu tiếng Anh và nguồn lực duy trì nội dung. Giữ nhất quán ngôn ngữ HTML và nội dung hiển thị khi người dùng chuyển ngôn ngữ.

Các bước rà HTML, nội dung hữu ích và liên kết nội bộ dựa trên hướng dẫn cho website JavaScript và hướng dẫn SEO của Google. [JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) · [SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)

## Đo kết quả và quyết định hằng tháng

| Chỉ số | Cách đo và cách dùng |
|---|---|
| Khả năng lập chỉ mục | Theo dõi số URL canonical đã gửi, đã được lập chỉ mục và lý do loại trừ theo từng URL. Mục tiêu kỹ thuật là 100% URL dự kiến lập chỉ mục trả 200, có canonical đúng và có liên kết nội bộ. Ghi riêng quyết định lập chỉ mục của Google. |
| Nhu cầu tìm kiếm | Hằng tuần đọc lượt hiển thị, lượt nhấp, CTR theo trang và nhóm truy vấn có hoặc không chứa LENEP. Trang có hiển thị tăng nhưng CTR thấp so với chính trang đó ở vị trí và thiết bị tương đương cần xem lại tiêu đề và mức khớp ý định. |
| Hiệu quả demo | Số phiên organic bắt đầu demo / số phiên organic vào trang có demo. Đo thêm tỷ lệ hoàn tất trong số phiên bắt đầu. Nếu nhiều người mở bài nhưng ít người thử, kiểm tra ví dụ, liên kết và trải nghiệm di động. |
| Kích hoạt | Đếm người dùng riêng biệt xuất thành công lần đầu trong 7 ngày kể từ phiên đến đầu tiên qua organic. Tỷ lệ kích hoạt tính trên người dùng mới đến qua organic cùng kỳ, đã đủ 7 ngày quan sát. Loại tài khoản thử nghiệm, chống đếm trùng khi tải lại và tách loại xuất đơn/lô. |
| Mốc quyết định | Ngày 14 chốt số nền có thể đo. Ngày 30 đặt mục tiêu tăng trưởng theo số tuyệt đối và nguồn lực biên tập. Ngày 60 kiểm tra truy vấn và điểm rơi của từng bài. Ngày 90 quyết định mở rộng theo số người kích hoạt và xu hướng truy vấn. Mẫu nhỏ cần báo cả tử số và mẫu số. |

Dùng Search Console cho dữ liệu tìm kiếm tổng hợp. Dùng thống kê sản phẩm cho luồng từ trang đích đến xuất tài liệu. Chỉ lưu nguồn truy cập, đường dẫn công khai đã bỏ tham số, sự kiện, thời gian và mã phân tích giả danh khi phù hợp với lựa chọn riêng tư của người dùng. Kết nối phiên trước và sau đăng nhập bằng mã nội bộ. Tránh gửi tên người dùng, URL Drive, nội dung Docs, dữ liệu Sheets và token tới hệ thống phân tích. Ghi tỷ lệ phiên đo được để giải thích dữ liệu thiếu.

## Hướng dẫn nghiệm thu từng bước

1. Chạy `node --test tests/seo.test.ts tests/public-routes.test.ts` với Node 24 trở lên. Mốc lập kế hoạch có 3 kiểm thử đạt. Khi triển khai, bổ sung ca kiểm thử route mới và chạy cả `npm test`, `npm run build`.
2. Mở /sitemap.xml trên website. Kiểm tra từng URL trả 200, mở được khi chưa đăng nhập, có canonical chính nó và nội dung chính ngay trong “Xem nguồn trang”. Kiểm tra /robots.txt trỏ đúng sitemap và một URL bất kỳ chưa tồn tại trả 404.
3. Mở bài mới từ /huong-dan trên điện thoại, tải lại, quay lại, rồi thử demo. Đạt khi liên kết, tiêu đề, ví dụ và hành động tiếp theo đúng ở cả lần tải trực tiếp và lần chuyển trang. Kiểm tra bản xuất từ dữ liệu giả khớp kết quả minh họa.
4. Trong URL Inspection, so sánh URL khai báo và canonical Google chọn khi dữ liệu đã có. Kiểm tra thử nghiệm trực tiếp để xác nhận Google truy cập và đọc được nội dung. Theo dõi báo cáo lập chỉ mục sau lần thu thập tiếp theo.
5. Chạy luồng thử có đánh dấu tài khoản kiểm thử. Đạt khi từng sự kiện xuất hiện đúng một lần, xuất thất bại không tạo sự kiện thành công và báo cáo kinh doanh loại được lượt thử. Sau 28 ngày, đối chiếu trang đích có lượt nhấp với phiên organic và kích hoạt theo cùng giai đoạn.
6. Cuối mỗi mốc, lưu ngày đo, URL, người thực hiện, kết quả và quyết định tiếp theo. Các mục chờ lúc bàn giao kế hoạch gồm Search Console, dữ liệu chuyển đổi, Core Web Vitals thực địa và kiểm tra sau phát hành bài mới.
