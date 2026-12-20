# Hướng dẫn tự nghiệm thu LENEP v1

Dùng tài liệu giả và tài khoản Google thử. Đánh dấu từng mục khi thấy kết quả trong cột **Cần thấy**. Nếu có lỗi, ghi số bước, thao tác và thông báo hiển thị. Với lỗi lưu, ghi thêm mã thao tác nếu gọi qua API hoặc tên và giờ của dòng trong **Lịch sử cập nhật**.

## 1. Khởi động và đăng nhập

1. Làm theo phần [cấu hình trong README](README.md). Dùng một cơ sở dữ liệu thử riêng và chạy **npm run db:migrate**, sau đó **npm run dev**.
2. Mở [LENEP cục bộ](http://localhost:5173). Tạo tài khoản email/mật khẩu hoặc chọn **Đăng nhập với Google**.
3. Vào **Tài khoản** và kết nối **Google Drive**. Xác nhận tên tài khoản LENEP và tài khoản Drive hiển thị riêng. Chọn **English**, xác nhận nút và thông báo giao diện đổi ngôn ngữ, rồi chuyển lại **Tiếng Việt**.
4. Nếu dùng cấu hình thử sẵn có, có thể khởi động bằng **LENEP_USE_TEST_CONFIG=1 npm run dev**. Chọn **Dùng tài khoản thử** để đi thẳng vào bài tập tài liệu. Dùng luồng OAuth thông thường để nghiệm thu Picker và liên kết tài khoản.
5. Tải lại trang khi Google Drive đã kết nối. Cần thấy **Tài liệu của tôi**. Chọn **Thêm tài liệu** để thấy ô dán liên kết và nút **Chọn từ Drive**. Khi một tài liệu đã mở, chọn **Đổi tài liệu** để hiện lại bộ chọn.

### Thử bản HTTPS tạm thời trên điện thoại

1. Mở link thử được gửi trong cuộc trò chuyện bằng Safari hoặc Chrome trên điện thoại. Cần thấy trang **Đăng nhập** của LENEP.
2. Chọn **Tạo tài khoản**. Dùng một địa chỉ thử như `lenep-mobile@example.test` và một mật khẩu riêng từ 12 ký tự. Khi đăng ký xong, mở **Tài khoản** và kiểm tra địa chỉ vừa nhập.
3. Mở **Tài liệu của tôi** và **Lịch sử cập nhật**. Với tài khoản mới, cần thấy **Chưa có tài liệu** và **Chưa có lần cập nhật**. Dùng các nút điều hướng và xoay màn hình để kiểm tra bố cục.
4. Trong **Tài khoản**, chọn **Đăng xuất**. Cần trở về màn hình đăng nhập. Đăng nhập lại bằng tài khoản thử vừa tạo để kiểm tra phiên.

Bản HTTPS dùng cơ sở dữ liệu thử tách riêng, hết hạn tối đa sau 12 giờ và cần máy chủ còn hoạt động. Đợt này đã xác nhận tải giao diện, đăng ký, đăng nhập và đăng xuất qua HTTPS, cùng biểu mẫu ở chiều rộng 390 px. Còn chờ xác nhận trên điện thoại thật. Các bài thử Google Docs, Picker và email đặt lại mật khẩu dùng môi trường đã cấu hình các dịch vụ tương ứng.

## 2. Chạy hợp đồng từ đầu đến cuối

### Kiểm tra màn hình Đánh dấu

1. Bôi đen riêng `125` sau **Số hợp đồng**. LENEP điền sẵn **Tên trường** là **Số hợp đồng** và **Loại dữ liệu** là **Số nguyên**. Đổi tên ngay trong ô rồi bấm **Thêm trường**. Nếu xóa tên trong ô, LENEP dùng tên gợi ý.
2. Sau khi thêm trường, cạnh **Trường cần điền** phải thấy **1 trường**. Trong khung, **Nội dung hiện tại** phải hiện `125`, bên cạnh các thiết lập tên, loại và **Bắt buộc**. Mở **Cách điền** để đổi từ **Nhập tay** sang **Tăng thêm 1**. Mở **Định dạng và mã trường** để thử đổi mã hoặc thêm chữ đứng trước hay sau. Dùng **Tab** và **Enter** để mở chú thích ⓘ cạnh **Mã trường**, rồi thử đóng bằng **Esc**.
3. Thử lần lượt `2026-11-29`, `29/11/2026`, `1.250,50` và `00125`. Cần thấy **Ngày**, **Ngày**, **Số có phần lẻ** và **Văn bản**. Liên kết hai vị trí với cùng một trường rồi kiểm tra tổng số trường và **Nội dung hiện tại**. Nếu hai chỗ có cùng nội dung, khung hiện một lần. Nếu hai chỗ khác nhau, khung liệt kê cả hai. Mở **Vị trí của trường này**, rồi dùng **Chọn trường** để chuyển qua lại. Khung phải cập nhật theo trường đang chọn và thu gọn danh sách vị trí mỗi lần chuyển.
4. Trên màn hình hẹp, dùng **Xem phần đã chọn** sau khi bôi đen hoặc dùng **Chạm để chọn**. Trong **Gợi ý đánh dấu**, bấm **Chỉnh** ở một dòng để xem tên, loại và ngữ cảnh. Khi chọn ngày mơ hồ, LENEP mở dòng đó để bạn chọn **Cách đọc ngày** trước khi thêm.
5. Chọn **Lưu mẫu**. Cần thấy **Đã lưu mẫu** và trang **Tài liệu của tôi**. Mở lại mẫu, nhập dữ liệu và xem trước. Nếu một trường có nhiều vị trí, tất cả những vị trí đó phải hiển thị cùng giá trị mới.
6. Với một trường số, mở **Cách điền** và chọn **Tính theo công thức**. Mở **Chèn hàm** để xem tên và công dụng của bảy hàm. Mở **Cách dùng các hàm** để kiểm tra cú pháp và ví dụ. Chọn **ROUND · Làm tròn** trên biểu thức trống. Ô **Công thức** phải hiện `ROUND(`. Điền `12.345, 2)` cho trường **Số có phần lẻ**, lưu mẫu, mở lại và xem trước. Giá trị phải tương ứng với `12.35` theo cách viết số đã chọn.

### Thiết lập hợp đồng thử

Tạo một Google Docs riêng. Đặt đoạn sau vào tab **Hợp đồng**, thêm tab **Phụ lục** với một đoạn cố định.

~~~text
Số hợp đồng: 125 | Mã đối chiếu: 125
Khách hàng: An
Đại diện: An
Ngày ký: 2025-01-31
Hết hạn: 2026-01-31
Phí: 0
Thuế: 0
Tổng USD: 0
Bằng chữ: Không
Ghi chú: [Giữ nguyên] | Hết dòng.
Unicode: 📄 Việt Nam
Kiểu chữ: ĐậmThường
Hai vùng kề nhau: XY
Mã một ký tự: Q
~~~

Đặt **Đậm** ở kiểu đậm và **Thường** ở kiểu thường. Có thể thêm một mục danh sách và một ô bảng đơn giản trong tab chính. Dán liên kết vào LENEP hoặc chọn tệp trong Picker. Nếu LENEP yêu cầu cấp quyền theo tệp, chọn đúng tệp đã dán. Dùng **Cách điền** để đổi nguồn dữ liệu và **Định dạng và mã trường** để chỉnh mã hoặc cách trình bày.

| Vùng chọn | Cấu hình cần đặt |
| --- | --- |
| Chỉ chuỗi 125 sau **Số hợp đồng** | Mã **contract**, **Số nguyên**, **Tăng thêm 1** |
| Chữ An ở hai dòng | Mã **customer**, **Văn bản**, **Nhập tay**. Dùng lại trường ở vị trí thứ hai. |
| Ngày ký | Mã **signed**, **Ngày**, **Nhập tay**, hiển thị DD/MM/YYYY |
| Hết hạn | Mã **due**, **Ngày**, **Tính từ một ngày khác**, nguồn **Ngày ký**, cộng **12 tháng**, hiển thị DD/MM/YYYY |
| Phí và Thuế | Mã **net** và **tax**, **Số có phần lẻ**, **Nhập tay**, định dạng tiếng Anh với 2 chữ số lẻ |
| Tổng USD | Mã **total**, **Số có phần lẻ**, **Tính theo công thức** `ROUND(net, 2) + ROUND(tax, 2)`, định dạng tiếng Anh, tiền tệ USD |
| Bằng chữ | **Văn bản**, **Viết số thành chữ**, nguồn **Tổng USD**, English, USD, viết hoa chữ đầu |
| Cả đoạn [Giữ nguyên] | **Văn bản**, bỏ chọn **Bắt buộc**, tiền tố dấu **[**, hậu tố dấu **]** |

1. Trong lúc đánh dấu, thử bôi đen ngược qua chữ đậm/thường và sửa biên một vùng. Thử xóa vùng rồi **Hoàn tác** và **Làm lại**. Nếu đánh dấu thêm vùng Unicode, hai vùng X/Y hoặc Q, nhập giá trị cho từng trường trước khi xem trước.
2. Chọn **Lưu mẫu**, rồi mở lại ngay từ **Tài liệu của tôi**. Cần vào được bước nhập dữ liệu, với các trường bắt buộc nhập tay hiện trước. Nhập khách hàng **Công ty Ánh Dương**, ngày ký **2025-01-31**, phí **125.10**, thuế **0.20**. Mở **Trường tùy chọn** và để ghi chú ở **Giữ nội dung hiện tại**. Mở **Trường tự động** để xem quy tắc đang áp dụng. **Đánh dấu lại** nằm trong **Tùy chọn**.
3. Chọn **Xem trước**. Cần thấy hợp đồng **126**, một giá trị khách hàng áp dụng hai vị trí, hết hạn **31/01/2026**, tổng **125.30**, chữ **One hundred twenty-five US dollars and thirty cents**. Bật **Hiện vị trí giữ nguyên** để thấy thêm ghi chú, rồi tắt để quay lại danh sách chỉ có thay đổi. Tạo lại bản xem trước với cùng lần cập nhật vẫn thấy **126**.
4. Chọn **Lưu thành tài liệu mới**. Nếu cần chọn nơi lưu, mở **Chọn thư mục khác** và chọn thư mục thử. Bấm **Tạo bản sao**. Khi thấy **Tài liệu của tôi**, mở liên kết kết quả và xác nhận mã đối chiếu vẫn là **125**, ghi chú giữ một cặp dấu, Phụ lục nguyên vẹn và vùng hỗn hợp dùng kiểu chữ của ký tự đầu khi được thay.
5. Chọn **Dùng kết quả cho lần tiếp theo**. Mở **Lịch sử cập nhật** và chọn **Dùng lại dữ liệu** cho lần đã lưu. Duyệt, nhập lại nếu cần rồi chọn **Ghi vào tài liệu hiện có** trên bản sao. Cần thấy đúng tên tài liệu đích và số mới **127** khi dùng cùng chuỗi mẫu. Xác nhận liên kết kết quả vẫn trỏ tới bản sao đó.
6. Mở **Tùy chọn** → **Lần mới**, rồi vào **Trường tùy chọn** và chọn **Xuất giá trị trống** cho ghi chú. Bản xem trước phải khóa ghi trực tiếp. Lưu bản sao, rồi dùng bản sao làm nguồn. Cần thấy **Ghi chú** trong danh sách cần đánh dấu lại. Để thử nhiều dòng, dán hai dòng vào một trường văn bản thủ công. Cần thấy lỗi ngay và nội dung đã dán còn trong ô.
7. Ở **Tài liệu của tôi**, mở nút ba chấm **Tùy chọn tài liệu** của một dòng. Cần thấy **Đổi tên hiển thị** và **Gỡ khỏi LENEP** ngay dưới dòng đó. Mở menu ở dòng khác và xác nhận menu trước tự đóng. Vào **Tài khoản** và kiểm tra ô chỉnh **Múi giờ** chỉ xuất hiện khi mở mục này.

### Kiểm tra trạng thái và đóng kết quả lưu

1. Từ **Xem trước**, bấm **Tạo bản sao** trên tài liệu giả. Trong lúc chờ, cần thấy trạng thái ngay trong màn hình **Xem trước thay đổi**. Kiểm tra nút lưu lần nữa chỉ xuất hiện khi có thể gửi lại yêu cầu hoặc sau khi duyệt bản xem trước mới.
2. Nếu ở lại màn hình xem trước đến khi hoàn tất, LENEP đưa về **Tài liệu của tôi** với thông báo **Đã tạo bản sao**. Mở liên kết kết quả, rồi bấm **Đóng** trên thông báo. Vào **Lịch sử cập nhật** để xác nhận kết quả vẫn có thể mở. Bấm tên lần lưu để xem chi tiết và dùng **Đóng** để thu lại.
3. Thử lưu lần nữa và chuyển sang **Tài khoản** khi đang chờ. Trạng thái chỉ hiển thị trong lần lưu hoặc chi tiết ở lịch sử. Sau khi hoàn tất, **Tài khoản** vẫn là màn hình đang mở. Mở **Lịch sử cập nhật** để kiểm tra bản sao.
4. Với một lần lưu cần đối soát, mở chi tiết từ lịch sử rồi thực hiện bước tiếp tục nếu đã xác minh đúng tệp. Khi lần lưu hoàn tất, lịch sử vẫn mở và dòng tương ứng cập nhật trạng thái.

### Kiểm tra hoa thường khi nhập dữ liệu

1. Dùng một mẫu thử có một trường **Văn bản** liên kết hai vị trí. Trên điện thoại, vào **Nhập dữ liệu**, chạm ô của trường và gõ `iPhone eKYC abc-001` bắt đầu bằng chữ `i` thường. Ô nhập cần giữ đúng chữ hoa và chữ thường vừa gõ.
2. Tải lại sau khi thấy **Đã lưu nháp** rồi bấm **Xem trước**. Cả hai vị trí phải hiện đúng `iPhone eKYC abc-001`.
3. Tạo bản sao thử và mở trong Google Docs. Cả hai vị trí phải khớp bản xem trước. Thao tác gõ bằng bàn phím trên Safari iOS hoặc Chrome Android cần xác nhận trên điện thoại thật.

## 3. Kiểm tra các tình huống còn lại

| Ca | Thực hiện | Cần thấy |
| --- | --- | --- |
| 1. Tài khoản và quyền | Với tài khoản A, mở tệp về sau bằng Picker. Với tài khoản B thiếu quyền đọc, thử mở cùng URL rồi chọn trong Picker. Thử một tệp chỉ đọc nhưng được sao chép. Kiểm tra tài khoản email và đăng nhập Google có cùng email trước khi chủ động liên kết. | Tài khoản LENEP độc lập, danh sách riêng. Tệp chưa cấp cho ứng dụng được hướng dẫn qua Picker. Tệp thiếu quyền đọc yêu cầu đổi tài khoản hoặc xin quyền. Tệp chỉ đọc cho tạo bản sao khi Google cho phép. |
| 2. UTF-16 và neo | Đánh dấu emoji cộng chữ dấu tổ hợp, vùng đậm/thường, Q và hai vùng X/Y đứng sát nhau. Đặt một trong hai vùng kề là tùy chọn. Ghi hai lần. Ở lần hai, chọn giữ vùng tùy chọn và sửa vùng kia. | Cả hai lần đúng vị trí. Neo kề giữ nguyên và vùng không đánh dấu giữ nguyên kiểu. |
| 3. Trường tùy chọn | Chạy bước 6 ở phần trước. Tạo công thức tham chiếu một trường số tùy chọn và cho trường số xuất trống. | Không có lệnh ghi vùng giữ nguyên. Bản sao có thể xuất trống. Tham chiếu thiếu giá trị báo lỗi. |
| 4–6. Công thức, đọc số và ngày | Chạy **npm test**. Thử trên giao diện **2^3^2**, **ROUND(-2.5,0)** và cộng 1 tháng cho **2024-01-31**. | Giá trị lần lượt là **512**, **-3** và **2024-02-29**. Các ca Decimal, VI/EN, VND/USD và nửa đêm đều đạt trong bộ test. |
| 7. Nguồn sửa sau xem trước | Tạo bản xem trước, sửa một phần ngoài vùng hoặc đổi loại danh sách trên Google Docs, rồi lưu. Thử cả hai chế độ. | LENEP dừng vì xung đột và giữ dữ liệu đang nhập để duyệt lại. Nếu đã giữ số, thao tác xuất hiện trong trạng thái cần xử lý để quyết định bỏ số. |
| 8. Phụ lục đổi lúc sao chép | Chạy bộ kiểm thử PostgreSQL ở phần 4. | Bộ mô phỏng xác nhận không có lệnh ghi Docs vào bản sao lệch. LENEP giữ tệp và hiện liên kết khi chưa xác minh được điều kiện dọn an toàn. |
| 9–10. Mất phản hồi và tranh số | Chạy bộ kiểm thử PostgreSQL. Thử tạo cùng một bản xem trước ở hai lần cập nhật riêng và gửi hai yêu cầu lưu. | Một thao tác giữ 126. Worker mới tiếp tục đối soát thao tác cũ, không tạo bản sao lần hai. Chỉ chốt số khi đã xác nhận ghi, hoặc ghi lịch sử bỏ số. |
| 11. Dữ liệu lịch sử | Sau một lần ghi thành công, giữ ID trường nhưng đổi kiểu một trường, xóa một trường khác rồi lưu lại cấu hình. Mở **Lịch sử cập nhật**, chọn **Dùng lại dữ liệu**. | Chỉ nạp đầu vào thủ công còn tương thích. Giao diện báo các trường bỏ qua. Công thức, ngày và số tự tăng được tính ở lần mới. |
| 12. Bảo toàn phần khung | So tab Phụ lục, chuỗi 125, ảnh, đầu/chân trang và bảng phức tạp của nguồn với bản sao. | Chữ và cấu trúc bên ngoài vùng vẫn nguyên. Văn bản dài hơn có thể làm đổi cách xuống dòng và phân trang. |

Nếu SMTP đã được cấu hình, đăng xuất rồi chọn **Quên mật khẩu** với tài khoản email thử. Mở liên kết nhận được, đổi mật khẩu, đăng nhập lại và xác nhận liên kết cũ bị từ chối nếu dùng lần hai.

### Kiểm tra giao diện ở chiều rộng hẹp

1. Mở LENEP trên điện thoại hoặc ở chiều rộng 320–390 px. Dùng bốn nút đầu trang để đổi giữa **Mẫu**, **Tài liệu**, **Lịch sử** và **Tài khoản**. Cần thấy mục hiện tại được tô màu và các trang không cần cuộn ngang.
2. Mở một Docs thử chưa đánh dấu. Trong **Tài liệu**, nhấn giữ một giá trị rồi kéo hai đầu vùng chọn. Bấm **Xem phần đã chọn**. Cần thấy đúng chuỗi, **Tên trường** và **Loại dữ liệu** đã được điền sẵn. Bấm **Thêm trường**, rồi dùng **Tài liệu** để đánh dấu tiếp. Với tài liệu dài, cuộn xuống và kiểm tra thanh chuyển khung vẫn hiện.
3. Trong **Trường**, mở **Vị trí của trường này** và chọn **Đổi phần đánh dấu**. LENEP mở lại tài liệu và hiển thị **Hủy đổi phần đánh dấu**. Hủy rồi chọn **Lưu mẫu**. Mở lại từ thư viện và xác nhận LENEP vào thẳng **Nhập dữ liệu**.
4. Bấm **Xem trước** khi còn thiếu một trường bắt buộc. Cần thấy lỗi tại trường. Điền giá trị, thử chạm tên trường để xem vị trí trong tài liệu, rồi trở về **Nhập dữ liệu**. Đầu vào đã điền phải còn nguyên.
5. Xem trước một giá trị dài. Cần thấy tên trường ở trên và **Trước** / **Sau** bên dưới, kể cả ở 320 px. Bật **Hiện vị trí giữ nguyên**, rồi **Tạo bản sao** và xác nhận trở về **Tài liệu của tôi** với liên kết kết quả.
6. Trên màn hình rộng, kiểm tra tài liệu và bảng trường vẫn nằm cạnh nhau.

Đã kiểm tra giao diện ở 320 và 390 px, thay đổi vùng chọn trong trình duyệt và luồng lưu trọn vẹn với Google Docs thử trên máy cục bộ. Còn chờ kiểm tra bằng ngón tay và bàn phím ảo trên iPhone hoặc Android, cùng OAuth/Picker ở địa chỉ Render và gửi email đặt lại mật khẩu với SMTP.

### Chọn bằng chạm, tìm chữ và đánh dấu các chỗ trùng

1. Tạo một tài liệu thử có ba dòng **Khách hàng: Nguyễn An**, **Người đại diện: Nguyễn An**, **Ghi chú: Nguyễn An** và một dòng **Khác: Nguyễn Anh**. Mở tài liệu trong LENEP. Chọn **Chạm để chọn**, chạm vào dòng khách hàng, rồi chạm **Nguyễn** và **An**. Chọn **Dùng phần đã chọn**. Cần thấy đúng `Nguyễn An`. Thử lại bằng **Tìm chữ** và chạm vào một kết quả có đúng ngữ cảnh.
2. Trong **Tên trường**, gõ ngay tên riêng như **Tên người ký**. Cần thấy nội dung mới từ ký tự đầu. Nếu để trống, LENEP dùng tên gợi ý khi thêm vị trí.
3. Mở **Chỗ có cùng nội dung**. Cần thấy hai dòng còn lại chứa `Nguyễn An`, với các ô chọn mặc định bỏ trống. Lượt tìm chỉ xét tab hiện tại và phân biệt hoa, thường và dấu. Bấm **Chọn tất cả**, bỏ chọn dòng ghi chú rồi bấm **Thêm 2 vị trí**. Nếu chỉ muốn chỗ đầu tiên, để nguyên các ô trống và bấm **Thêm trường**.
4. Sau khi thêm vị trí, mở **Định dạng và mã trường**, chạm ô **Mã trường** và gõ thử mã mới. Mã đang có được chọn để gõ đè.
5. Lưu cấu hình, mở lại từ thư viện, nhập **Trần Bình** và xem trước. Cần thấy hai vị trí của cùng một trường. Trong **Tên bản sao**, gõ tên riêng hoặc để trống để dùng tên gợi ý. Sau khi tạo bản sao, cần thấy tên khách hàng và người đại diện đã đổi. Ghi chú **Nguyễn An** và dòng **Nguyễn Anh** giữ nội dung cũ.

Đã kiểm tra cả hai cách chọn ở 390 px, thử chọn chữ trực tiếp ở màn hình rộng, và đọc lại bản sao Google Docs thử để đối chiếu hai vị trí đã chọn. Còn chờ thao tác cảm ứng thật trong Safari hoặc Chrome trên điện thoại.

### Thử với hợp đồng mẫu

1. Kết nối Google Drive, mở màn hình **Mở Google Docs** rồi bấm **Tạo hợp đồng mẫu để thử**. LENEP mở tài liệu **LENEP · Hợp đồng dịch vụ mẫu** trong bước **Đánh dấu**. Mở lại bằng nút này dùng cùng mẫu trong Drive hiện tại.
2. Đánh dấu `DV-001` và `Nguyễn Minh An` thành hai trường văn bản, rồi lưu mẫu. Nhập `DV-002` và `Trần Minh Hà` ở bước **Nhập dữ liệu**.
3. Bấm **Xem trước**, kiểm tra hai thay đổi rồi chọn **Tạo bản sao**. Mở bản sao trong Google Docs và kiểm tra hai giá trị mới. Mở mẫu nguồn và kiểm tra hai giá trị gốc cùng phần phí dịch vụ.

### Mở tài liệu từ liên kết Google Drive

1. Dùng một Google Docs thử đã chia sẻ cho tài khoản Google đang kết nối với LENEP. Dán liên kết dạng `drive.google.com/file/d/.../view` và bấm **Mở tài liệu**. Nếu LENEP chưa có quyền đọc, Google Picker tự mở và hiển thị tệp tương ứng với link khi tài khoản có quyền truy cập. Thử hủy rồi bấm **Cấp quyền cho tệp** để mở lại. Chọn tệp để tiếp tục vào tài liệu trên LENEP. Nếu tệp vắng trong Picker, kiểm tra tài khoản đang kết nối và quyền chia sẻ trực tiếp của tài khoản đó.
2. Dán liên kết Drive của một tệp `.txt` hoặc `.docx`, hoặc chọn tệp qua **Chọn từ Drive**. Sau khi cấp quyền theo tệp, bấm **Chuyển thành Google Docs**. LENEP phải mở bản Google Docs mới để đánh dấu và giữ tệp nguồn ở Drive. Đối chiếu nội dung sau chuyển đổi, đặc biệt với bố cục Word phức tạp.
3. Mở lại link tệp nguồn chưa sửa và chọn chuyển đổi lần nữa. LENEP phải mở cùng bản Google Docs. Nếu nguồn bị khóa tải xuống, LENEP phải hướng dẫn xin chủ tệp cấp quyền tải xuống.

### Đối chiếu bố cục tài liệu với Google Docs

1. Mở mẫu có danh sách đánh số trong LENEP. Số và dấu chấm nằm cùng dòng với chữ đầu đoạn. Những dòng dài xuống hàng phải bắt đầu tại lề nội dung của mục. Bôi đen một phần chữ trong mục và kiểm tra vùng chọn chỉ chứa chữ cần thay.
2. Nếu tệp nguồn là `.docx`, bấm **Mở trên Google Docs** trong LENEP để mở đúng bản Google Docs sau chuyển đổi. Đối chiếu riêng với bản Word gốc nếu cần kiểm tra Google đã chuyển đổi như thế nào.
3. Bấm **Xem bản Google** cạnh tên tài liệu. Thử cả trong trình duyệt tích hợp và với tài liệu có ít nhất hai trang. Kiểm tra trang đầu có nội dung, số trang khớp với bản in từ Google, và **Trang sau**/**Trang trước** hiển thị đúng trang. So sánh lề, cách xuống dòng và vị trí từng mục, rồi thử **Tải bản PDF**. Đóng hộp thoại và xác nhận vùng làm việc vẫn dùng được. Khi Google không cho xuất PDF, vẫn có thể mở tài liệu trực tiếp bằng nút **Mở trên Google Docs**.
4. Trong **Tìm chữ**, tìm một cụm từ chỉ xuất hiện ở ô gộp rồi tìm một cụm từ trong ô đơn. Ô gộp phải hiện lý do vùng đó chưa hỗ trợ đánh dấu. Ô đơn phải cho chọn kết quả và lưu bản sao. Mẫu Word Short Form Contract của GOV.UK có thể thử lần lượt với `contract reference number` và `The Services are:` sau khi chuyển thành Google Docs.

### Xóa trường trong bước Đánh dấu

1. Mở mẫu thử có một trường đã mất dấu. Trong bước **Đánh dấu**, chọn trường trong bảng bên phải và bấm **Xóa trường**. Cảnh báo của trường sẽ biến mất. Bấm **Hoàn tác** để kiểm tra trường xuất hiện lại, rồi bấm **Làm lại** để xóa lần nữa.
2. Khi còn **0 trường**, bấm **Lưu mẫu**. Mở lại từ thư viện và xác nhận LENEP vào bước **Nhập dữ liệu** với **0 trường**. Đối chiếu nội dung trên Google Docs để kiểm tra chữ gốc vẫn còn.
3. Thử xóa một trường có nhiều vị trí khi mẫu còn trường khác. Tất cả vị trí của trường đã xóa phải biến mất khỏi LENEP. Nếu một trường khác dùng nó trong công thức hoặc tham chiếu, chỉnh quy tắc của trường đó trước khi lưu.

### Cảnh báo khi bôi đen

1. Trong **Đánh dấu**, kéo chọn chữ qua hai đoạn và giữ chuột một lúc. Tài liệu phải đứng yên và cảnh báo xuất hiện ở góc dưới bên phải sau khi thả chuột.
2. Bôi đen lại chữ trong một đoạn. Cảnh báo phải biến mất, khung tài liệu giữ nguyên vị trí và **Phần chữ đã chọn** hiện đúng nội dung. Thử thêm ở chiều rộng 390 px hoặc trên điện thoại. Cảnh báo ở cạnh dưới màn hình và khung tài liệu giữ nguyên vị trí khi cảnh báo hiện hoặc tắt.

### Định dạng nhập ngày

1. Mở mẫu có trường ngày nhập tay. Trong **Nhập dữ liệu**, trình duyệt chưa từng đổi tùy chọn sẽ hiển thị **Định dạng nhập ngày** là `dd/mm/yyyy`. Nhập `13/10/2026` rồi đổi sang `mm/dd/yyyy`. Ô ngày phải hiện `10/13/2026` và vẫn là ngày 13 tháng 10.
2. Đổi lại `dd/mm/yyyy`, nhập `31/04/2026` và kiểm tra LENEP báo ngày không hợp lệ. Sau khi sửa hoặc chọn ngày bằng biểu tượng lịch, bấm **Xem trước**. Cột **Sau** phải thể hiện đúng ngày, theo định dạng xuất đã chọn cho trường.
3. Tải lại LENEP trong cùng trình duyệt. Định dạng nhập đã chọn và ngày hợp lệ đã lưu nháp phải được hiển thị lại.

### Thử lại khi lần lưu để lại bản sao chưa cập nhật

1. Mở lại **tài liệu nguồn** trong LENEP. Kiểm tra dữ liệu nháp và bấm **Xem trước**. Cột **Sau** phải hiện các giá trị muốn ghi.
2. Chọn **Lưu thành tài liệu mới**. Chờ trạng thái **Đã tạo bản sao** rồi mở liên kết trong kết quả lần lưu mới. Kiểm tra đúng giá trị ở vị trí đã đánh dấu, đồng thời đối chiếu phần văn bản ngoài vùng và danh sách còn sử dụng.
3. Nếu một lần lưu hiện **Dừng vì xung đột**, nút **Xem bản sao chưa cập nhật** mở tệp Drive mà LENEP đã giữ lại trước khi ghi. Xem thời điểm trong lịch sử để phân biệt lần đó với lần lưu thành công.

### Hiển thị và thiết lập trang Google Docs

1. Tạo tài liệu thử ở chế độ **Pages** trong Google Docs. Thêm một dòng căn đều có nhãn và dãy dấu chấm dài vừa hết chiều ngang trang. Mở cùng tài liệu trong LENEP trên máy tính. Thu hẹp cửa sổ và kiểm tra dòng đó giữ cách xuống hàng khi LENEP thu nhỏ trang.
2. Trong khung tài liệu LENEP, chọn **Thiết lập trang** rồi chọn **A4 · Lề trái 3 cm, còn lại 2 cm**. Hộp thiết lập phải hiện **A4**, **Dọc**, **Trái 3**, **Trên 2**, **Dưới 2**, **Phải 2**. Chọn **Áp dụng** để xem trang trong LENEP với khổ và lề mới.
3. Chọn **Xem trước** (hoặc **Xem trước thiết lập trang** với tài liệu thử chưa đánh dấu). Kiểm tra mục **Thiết lập trang khi lưu**, sau đó chọn **Lưu thành tài liệu mới** và lưu. Mở bản sao từ kết quả, vào **File → Page setup** trong Google Docs. Nếu Google Docs dùng inch, kết quả hiển thị gần **1.18** ở lề trái và **0.79** ở các lề còn lại. Kiểm tra lại tệp nguồn để xác nhận thiết lập gốc còn nguyên.
4. Trên một tệp thử có quyền chỉnh sửa, làm lại và chọn **Ghi vào tài liệu hiện có**. Tải lại tệp thử trong Google Docs để xác nhận lề mới. Nếu tài liệu có nhiều tab, đối chiếu tab đã chọn và một tab khác.

### Phân trang trong khung tài liệu

1. Tạo tài liệu Google Docs ở chế độ **Pages**, với nhiều đoạn văn đủ vượt quá một trang và một dấu ngắt từ **Insert → Break → Page break**. Mở tài liệu trong LENEP. Cần thấy các tờ giấy riêng khi cuộn, và đoạn sau ngắt thủ công phải bắt đầu ở tờ tiếp theo.
2. Trong **Thiết lập trang**, đổi sang A4 ngang rồi chọn **Áp dụng**. Kiểm tra nội dung được dàn lại theo khổ mới. Bôi đen một chuỗi có dấu và emoji ở tờ sau; **Phần chữ đã chọn** phải giữ đúng từng ký tự. Với tài liệu đã có mẫu, bấm tên trường và kiểm tra LENEP cuộn đến đúng vị trí, kể cả khi vị trí nằm ở tờ sau.
3. Thử một bảng nhiều hàng đơn giản và một tài liệu **Pageless**. Bảng cần chuyển sang tờ tiếp theo theo hàng và giữ thứ tự nội dung. Tài liệu **Pageless** hiển thị liền mạch.
4. Mở một tài liệu hai trang có đầu trang và chân trang chung dạng văn bản. Mỗi tờ trong khung LENEP cần hiện cùng đầu và chân trang. Tìm chữ chỉ có ở đầu trang để xác nhận LENEP tiếp tục đánh dấu trong nội dung chính. Chọn **Xem bản Google** để đối chiếu bố cục in, kể cả đầu và chân trang khác nhau theo trang hoặc phần.

Vị trí ngắt tự động của LENEP dựa trên nội dung hiển thị trong trình duyệt. Trên màn hình hẹp chữ được dàn lại để dễ đọc. Một đoạn hoặc khối bảng có ô gộp dọc cao hơn tờ giấy có thể làm tờ đó dài hơn. Khi mở hoặc xuất tệp, Google Docs tự phân trang theo bố cục đầy đủ.

## 4. Chạy lại bằng lệnh

~~~bash
npm run build
npm test
LENEP_TEST_DATABASE_URL='<URL-cơ-sở-dữ-liệu-test-riêng>' TOKEN_ENCRYPTION_KEY="$(openssl rand -base64 32)" npm run test:db
~~~

Để chạy phép thử Google tự động với cấu hình thử cục bộ, mở thêm terminal trong khi máy chủ dev chạy với **LENEP_USE_TEST_CONFIG=1**.

~~~bash
npm run verify:google -- --from-test-config --extended-structure
npm run verify:v1 -- --from-test-config
~~~

Mỗi lượt tạo tệp riêng trên Drive. Kiểm tra trường **status** trong **.lenep/google-evidence.json** và **.lenep/v1-google-evidence.json**. Khi cả hai báo **passed**, mở liên kết kết quả bằng tài khoản test có quyền. Xem [báo cáo nghiệm thu](BAO_CAO_NGHIEM_THU.md) để biết phần đã chạy và phần cần xác nhận trên trình duyệt.

## 5. Triển khai và nghiệm thu trên địa chỉ cố định

### Gắn dịch vụ với tài khoản của bạn

1. Đưa mã LENEP lên kho GitHub mà Render đọc được. Dịch vụ hiện dùng nhánh `master` của kho công khai **VictorHoward2/Tools.Lenep**. Giữ `.env`, tệp thông số, bằng chứng kiểm thử và bản sao lưu ngoài Git. [Kho nguồn LENEP](https://github.com/VictorHoward2/Tools.Lenep)
2. Tạo một dự án PostgreSQL trên Neon Free. Trong **Connect**, lấy URL kết nối **Direct** dành cho máy chủ và đặt `sslmode=verify-full` để xác thực máy chủ PostgreSQL. Dùng một cơ sở dữ liệu mới nếu chỉ cần đưa website lên. Việc chuyển dữ liệu hiện tại cần sao lưu riêng, kèm khóa mã hóa hiện tại nếu chuyển cả kết nối Drive. [Kết nối Neon Postgres](https://neon.com/docs/connect/connect-from-any-app)
3. Trong Render, chọn **New → Blueprint**, kết nối kho riêng tư và dùng `render.yaml` với gói **Free**. Điền URL Neon vào biến `DATABASE_URL` trên Render. Blueprint tạo `TOKEN_ENCRYPTION_KEY` và áp dụng migration lúc khởi động. Giữ khóa để các lần triển khai sau tiếp tục giải mã kết nối Drive. [Render Blueprints](https://render.com/docs/infrastructure-as-code)
4. Khi Render báo **Live**, lấy địa chỉ HTTPS của dịch vụ. Mở trang chính và đường dẫn `/healthz`. Cần thấy trang đăng nhập LENEP và `{"status":"ok"}` tương ứng. Nếu dùng tên miền riêng, khai báo tên miền trên Render, sau đó đặt `WEB_ORIGIN` theo tên miền đó. [Tên miền riêng trên Render](https://render.com/docs/custom-domains)

### Kết nối Google và kiểm tra trên điện thoại

1. Trong dự án Google Cloud đã bật Docs API, Drive API và Picker API, dùng OAuth client loại **Web application**. Thêm địa chỉ HTTPS ở bước trên vào **Authorized JavaScript origins** và thêm đường dẫn `/auth/google/callback` của cùng địa chỉ vào **Authorized redirect URIs**. Giới hạn khóa Picker theo địa chỉ website và Picker API. Với chế độ OAuth **Testing**, thêm tài khoản thử đã chỉ định. Google đặt thời hạn 7 ngày cho refresh token trong chế độ này khi xin quyền Drive. [OAuth web server](https://developers.google.com/identity/protocols/oauth2/web-server) · [Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker) · [Thời hạn token](https://developers.google.com/identity/protocols/oauth2#expiration)
2. Điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_PROJECT_NUMBER` và `GOOGLE_PICKER_KEY` trong **Environment** của dịch vụ Render rồi triển khai lại. LENEP suy ra redirect từ địa chỉ Render hoặc `WEB_ORIGIN`. Chỉ đặt `GOOGLE_REDIRECT_URI` nếu cần ghi đè địa chỉ được suy ra.
3. Mở website bằng Safari hoặc Chrome, thử từ mạng di động. Đăng nhập Google, mở **Tài khoản** và chọn **Kết nối Google Drive**. Cần thấy hai trạng thái đăng nhập LENEP và kết nối Drive.
4. Mở một Google Docs thử qua Picker, bôi đen một giá trị, lưu cấu hình, mở lại, nhập giá trị mới và tạo bản sao. Cần quay lại **Tài liệu của tôi** với liên kết kết quả. Tải lại trang và kiểm tra vẫn thấy mẫu cùng lịch sử.
5. Nếu cần đặt lại mật khẩu qua email, điền `SMTP_URL` và `SMTP_FROM` trên Render với dịch vụ gửi thư hỗ trợ cổng phù hợp. Render Free chặn các cổng SMTP 25, 465 và 587. Dùng tài khoản thử để xác nhận nhận được liên kết và liên kết chỉ dùng được một lần. [Giới hạn Render Free](https://render.com/docs/free)

Render Free có thể mất khoảng một phút để mở lại sau 15 phút không có lưu lượng. Neon Free có hạn mức tính toán hằng tháng và dung lượng lưu trữ. [Giới hạn Render Free](https://render.com/docs/free) · [Hạn mức Neon Free](https://neon.com/blog/neon-free-plan-1-gb-per-project)

### Kết quả kiểm tra trên Render ngày 30/11/2026

1. Mở [LENEP](https://lenep.onrender.com/) bằng trình duyệt điện thoại. Cần thấy màn hình đăng nhập. Bản triển khai dùng Render Free và lưu dữ liệu trên Neon.
2. Kiểm tra [trạng thái dịch vụ](https://lenep.onrender.com/healthz). Khi máy chủ và PostgreSQL sẵn sàng, trang trả `{"status":"ok"}`.
3. Tạo tài khoản thử, mở **Tài liệu của tôi**, đăng xuất và đăng nhập lại. Cần thấy thư viện trống của tài khoản vừa tạo. Luồng này đã được xác nhận trên dịch vụ thật, và màn hình đăng nhập đã được kiểm tra ở chiều rộng 390 px.
4. Render đã nhận bốn biến OAuth và Picker. Trên website thật, nút **Đăng nhập với Google** đã mở trang đăng nhập Google. Đã xác nhận Google nhận callback HTTPS `/auth/google/callback` cho cả đăng nhập và kết nối Drive, và LENEP chỉ xin quyền Drive theo tệp (`drive.file`).
5. Trên điện thoại, mở LENEP và chọn **Đăng nhập với Google**. Sau khi quay về LENEP, vào **Tài khoản → Kết nối Google Drive** và cấp quyền trên trang Google. Cần thấy tài khoản Drive đã kết nối. Tiếp theo, mở một Google Docs thử bằng **Chọn từ Drive**, đánh dấu một vị trí và tạo bản sao. Kết quả đúng là LENEP quay về **Tài liệu của tôi** và có liên kết bản sao. Các bước cần người dùng cấp quyền Google, xác nhận Picker, thử bằng ngón tay và kiểm tra email đặt lại mật khẩu vẫn còn chờ.
6. Nếu cần đổi cấu hình sau này và trang Credentials báo `resourcemanager.projects.get (Missing)`, chuyển sang tài khoản quản lý dự án đã bật xác minh hai bước. [Quyền cấu hình OAuth](https://docs.cloud.google.com/iam/docs/roles-permissions/oauthconfig)

### Kiểm tra bản công khai sau khi triển khai Premium và Quản trị

1. Trong Render, mở dịch vụ **lenep → Deploys**. Bản triển khai mới cần hiển thị **Live** với đúng commit trên nhánh `master`. Mở [trạng thái dịch vụ](https://lenep.onrender.com/healthz) và kiểm tra phản hồi `{"status":"ok"}`.
2. Mở [LENEP](https://lenep.onrender.com/) và chọn **Bảng giá**. Khi `LENEP_PREMIUM_ALL=1`, cần thấy **Miễn phí trong giai đoạn thử** ở gói Premium và nút **Đăng nhập để dùng Premium**. Đăng nhập bằng tài khoản thường rồi mở **Gói của tôi**. Cần thấy Premium miễn phí đã tự bật và lịch sử đơn hàng vẫn trống với tài khoản mới. Khi kết thúc giai đoạn thử, đặt `LENEP_PREMIUM_ALL=0` và triển khai lại.
3. Với tài khoản thử đã được cấp Premium, mở một Google Docs giả, kiểm tra **Gợi ý đánh dấu** và xuất một lô nhỏ theo mục 6. Kiểm tra bản sao mở được từ **Lịch sử cập nhật → Lô tài liệu**. Thử nguồn Sheets riêng khi dự án Google Cloud đã bật Google Sheets API.
4. Mở [Quản trị](https://lenep.onrender.com/admin) bằng tài khoản thường rồi bằng tài khoản đã được cấp vai trò. Tài khoản thường cần thấy thông báo thiếu quyền. Tài khoản quản trị cần thấy **Tổng quan**, **Đơn hàng**, **Tài khoản**, **Lô tài liệu** và **Nhật ký**. Nghiệm thu thay đổi dữ liệu bằng tài khoản và lô thử theo mục 8.
5. Trước khi nhận thanh toán thật, xác nhận giá và chính sách của đơn vị bán, cấu hình payOS và webhook, rồi thực hiện các bước trong mục 7 trên môi trường thử.

## 6. Nghiệm thu LENEP Premium

1. Trên môi trường thử, chạy `npm run db:migrate`, đặt `LENEP_PREMIUM_ALL=1` và khởi động lại ứng dụng. Mở LENEP, đăng nhập và kết nối đúng Drive thử. Tài khoản có quyền thấy **Gợi ý đánh dấu** trong trình tạo mẫu và **Xuất hàng loạt** trong menu của mẫu đã lưu. Kiểm tra thêm tài khoản ngoài danh sách Premium khi dùng cấu hình theo ID.
2. Mở Google Docs giả có `Khách hàng: Nguyễn An`, `Người đại diện: Nguyễn An`, `Ngày ký: 03/04/2026`, `Mã hồ sơ: 00125` và `{{khach_hang}}`. Chọn **Gợi ý đánh dấu**. Cần thấy hai tên được đề xuất riêng, mã là văn bản và ngày cần xem lại. Chọn thứ tự ngày, thêm vùng rồi bấm **Hoàn tác** và **Làm lại** trước khi lưu cấu hình. Sửa Docs ở tab trình duyệt khác trong lúc đang duyệt để kiểm tra LENEP yêu cầu mở lại trước khi thêm vùng.
3. Từ thư viện, chọn **Xuất hàng loạt → Tạo lô mới**. Nhập hoặc dán bảng có hai dòng hợp lệ và một dòng thiếu trường bắt buộc. Bấm **Lưu nháp lô**, mở lại từ **Lịch sử cập nhật → Lô tài liệu**, rồi vào **Ghép cột → Kiểm tra và xem trước**. Cần thấy đúng ô lỗi, đúng mã có số 0 đầu, phần trước/sau của dòng đã chọn và nút **Tạo 2 tài liệu**.
4. Lặp với CSV UTF-8, dùng tên có dấu phẩy trong ngoặc kép. Thử Sheets qua Picker với bảng chia sẻ chỉ đọc. Chọn vùng gồm tiêu đề, đổi thứ tự cột, làm mới và duyệt lại dữ liệu. Cần thấy cặp ghép tiêu đề duy nhất được khôi phục, cột đổi tên hoặc trùng tên cần xác nhận, và giá trị số/ngày khớp giữa các nguồn.
5. Xuất lô vào thư mục thử, tải lại trong lúc đang chạy và mở lại qua lịch sử. Cần thấy mỗi dòng hoàn tất có một bản sao, số tự tăng theo thứ tự duyệt của lô và dòng lỗi chưa xuất. Thử sửa dữ liệu Sheet sau khi duyệt để kiểm tra bản sao vẫn dùng giá trị đã chốt. Nếu nguồn hoặc quyền đích đổi giữa lô, cần thấy tạm dừng các dòng chưa bắt đầu và có thao tác tiếp tục hoặc chuyển dòng đủ điều kiện sang nháp mới.
6. Trên điện thoại, chuyển giữa **Dữ liệu** và **Ghép cột**, lọc dòng, mở bản xem trước và liên kết kết quả. Kiểm tra vùng chọn trong tài liệu cuộn tới đúng vị trí và chữ trên nút vẫn đọc được ở chiều rộng 390 px.
7. Tải CSV một cột với tiêu đề khác tên trường. Cần thấy đủ dữ liệu và có thể ghép cột thủ công. Dán bảng có tiêu đề TSV chưa khớp hoặc dòng thiếu ô vào bảng LENEP. Cần thấy thông báo sửa bảng, các dòng trong nháp vẫn giữ nguyên. Khi dùng cột mã dòng để làm mới Sheets, nếu mã bị trùng ở dữ liệu mới, hai dòng phải được đưa ra duyệt lại và báo trùng khi xem trước.
   Dùng **Tải CSV mẫu** với mẫu có hai trường nhập tay và một trường công thức. Tệp UTF-8 chỉ chứa mã của hai trường nhập tay trong hàng tiêu đề. Điền hai dòng, giữ nguyên mã cột rồi tải tệp lại. Ở **Ghép cột**, hai trường phải khớp đúng mã. Ở bản xem trước và bản sao đã lưu, trường công thức phải nhận giá trị tính theo từng dòng.
8. Xuất lô còn một dòng lỗi. Trong lúc các dòng đang chạy, kiểm tra **Mở kết quả** chỉ xuất hiện sau khi LENEP báo **Đã tạo bản sao**. Chuyển dòng lỗi sang nháp mới rồi mở lại lô gốc. Cần thấy **Đã chuyển sang nháp mới** và nút chuyển dòng biến mất nếu đã hết dòng đủ điều kiện. Nếu Google chưa bật Sheets API, cần thấy thông báo rõ và có thể tiếp tục bằng bảng LENEP hoặc CSV.

Bản đầu giới hạn 100 dòng và 80 cột mỗi lô. CSV nhận UTF-8. **Lô tài liệu** lưu kết quả trong LENEP. Các nguồn Google Sheets và CSV được nhập vào nháp rồi chốt khi duyệt chạy. Ca dùng Picker, Sheets API và lưu Google Docs trên môi trường triển khai cần dữ liệu và quyền Google thử. [Đặc tả Premium và dữ liệu mẫu](THIET_KE_PREMIUM.md)

## 7. Nghiệm thu bán gói Premium

### Thử quyền có kỳ hạn

1. Chạy `npm run db:migrate` trên DB thử. Đặt `LENEP_CHECKOUT_ENABLED=0`. Tạo tài khoản thử và lấy ID LENEP từ bảng `app_users`. Nếu tài khoản này có quyền từ biến môi trường, gỡ quyền thử và khởi động lại để kiểm tra hạn mức trong PostgreSQL.
2. Đặt `LENEP_BILLING_OPERATOR` là tên người vận hành rồi chạy `npm run billing:admin -- grant ID_TAI_KHOAN 7 3 "Nghiem thu"`. Mở **Bảng giá → Gói của tôi**. Cần thấy Premium có kỳ hạn 7 ngày và 3 lượt. Duyệt lô 2 dòng. Cần thấy giữ 2 lượt khi xếp lưu và chuyển sang đã dùng khi hoàn tất. Lô vượt 1 lượt còn lại phải dừng khi xác nhận.
3. Thử gia hạn trước khi hết kỳ. Cần thấy ngày hết hạn tổng được kéo dài, lượt hiện tại vẫn thuộc kỳ hiện tại và hạn mức mới bắt đầu vào kỳ sau. Với kỳ đã hết hạn, tài khoản vẫn vào được **Lịch sử cập nhật → Lô tài liệu** và mở liên kết có quyền, còn bước xác nhận lô mới yêu cầu Premium.
4. Tra bằng `npm run billing:admin -- status`, `account ID_TAI_KHOAN` và `batch ID_LO`. Kết quả gồm trạng thái, số lượt hoặc số thao tác theo nhóm. Dùng `order MA_DON` để xem giao dịch và lịch sử đối soát.

### Thử thanh toán

1. Trên môi trường thử HTTPS, thiết lập các biến bán gói và chính sách trong README. Đăng ký URL webhook với payOS. Xác nhận cổng nhận được phản hồi cho webhook kiểm tra. Chỉ bật thanh toán với tài khoản thương nhân thử và giá thử đã chốt.
2. Mở **Bảng giá**, xác nhận thấy đúng tài khoản, giá, kỳ hạn, hạn mức và điều khoản. Chọn mua rồi mở lại **Gói của tôi**. Cần thấy đúng mã đơn và link đang chờ. Dùng hai tài khoản để kiểm tra mỗi tài khoản chỉ lấy được đơn của mình.
3. Với giao dịch thử đã được phép, thanh toán đúng số tiền và quay lại LENEP. Cần thấy **Đã thanh toán**, đúng một kỳ Premium, và email xác nhận nếu đã cấu hình SMTP. Mở lại trang hoặc kiểm tra trạng thái nhiều lần. Ngày hết hạn và hạn mức cần giữ nguyên.
4. Thử hủy, webhook sai chữ ký, webhook gửi lặp, lệch số tiền hoặc mất phản hồi. Đơn sai dữ liệu hoặc đến sau hạn chưa xác minh được thời điểm trả tiền cần chuyển **Cần đối soát**. Đơn đang xác minh giữ mã cũ để tra lại. Khi xác minh được cổng đã nhận đủ tiền cho đơn cần đối soát, dùng `npm run billing:admin -- accept MA_DON LY_DO`.
5. Hoàn tiền theo quy trình thương nhân đã chốt. Sau khi xác nhận đã hoàn tiền tại cổng hoặc ngân hàng, chạy `npm run billing:admin -- record-refund MA_DON LY_DO`. Cần thấy **Đã hoàn tiền** và quyền của kỳ tương ứng bị thu hồi. Các kỳ khác giữ lịch đã cấp. Giao dịch hoàn tiền thực hiện tại kênh thanh toán của chủ thể bán.
6. Nghiệm thu một khách từ thanh toán đến xuất lô thật bằng Google Docs thử. Trước khi mở công khai, xác nhận hóa đơn, hỗ trợ, đối soát, sao lưu và khôi phục với người phụ trách. Để dừng nhận đơn mới, đặt `LENEP_CHECKOUT_ENABLED=0` rồi khởi động lại. Giữ cấu hình cổng để tiếp tục xác minh đơn đã tạo.

Giá, chính sách chính thức, thông tin thương nhân, giao dịch thật và phát hành hóa đơn cần chủ thể bán cung cấp. Bộ kiểm thử trong kho mã dùng payOS mô phỏng và PostgreSQL thử. [Kế hoạch mở bán](KE_HOACH_THUONG_MAI.md) · [Tài liệu payOS](https://payos.vn/docs/api/)

## 8. Nghiệm thu trang quản trị

1. Chạy migration trên môi trường thử. Tạo bốn tài khoản giả. Dùng `billing:admin set-role` theo README để cấp vai trò chủ hệ thống, rồi cấp **Tài chính** và **Hỗ trợ** trong mục **Tài khoản**. Tài khoản còn lại giữ vai trò khách. Chủ hệ thống thấy liên kết **Quản trị**. Tài khoản khách khi mở `/admin` phải thấy thông báo thiếu quyền và API quản trị trả 403.
2. Đăng nhập bằng chủ hệ thống, chọn tài khoản khách rồi cấp **7 ngày, 20 lượt** với lý do. Mở **Gói của tôi** của khách để đối chiếu ngày và số lượt. Giữ nguyên cùng yêu cầu rồi thử gửi lại. Cần có một kỳ và một mục nhật ký. Sau đó thu hồi kỳ thử. Kỳ từ đơn hàng được xử lý qua **Đơn hàng**.
3. Đăng nhập bằng Tài chính. Mở đơn thử cần đối soát. Kiểm tra trường hợp payOS trả sai số tiền, rồi kiểm tra giao dịch đúng tiền đã chuẩn bị. Nút cấp kỳ chỉ hoạt động khi bằng chứng đủ điều kiện. Mở cùng đơn ở hai phiên và xác nhận gần nhau. Cần có đúng một kỳ. Với giao dịch đã hoàn qua kênh thử, nhập mã tham chiếu và lý do rồi kiểm tra kỳ gắn với đơn bị thu hồi. Đăng nhập bằng Hỗ trợ và kiểm tra thao tác tài chính bị từ chối.
4. Mở lô giả có dòng dừng vì Drive hoặc đang xác minh. Cần thấy mã lô, mã thao tác, trạng thái, mã lỗi và trạng thái lượt. Thêm ghi chú hỗ trợ rồi đối chiếu trong **Nhật ký**. Chi tiết lô chỉ có thông tin vận hành cần hỗ trợ.
5. Giữ một phiên quản trị lâu hơn 10 phút rồi thử cấp kỳ. Cần thấy hướng dẫn đăng nhập lại. Sau khi đăng nhập lại, kiểm tra thao tác đã xác nhận được ghi với ID người thực hiện. Trên điện thoại, mở một dòng, đóng chi tiết và kiểm tra bộ lọc hoặc trang danh sách vẫn giữ.
6. Trước khi dùng trên môi trường thật, kiểm tra vai trò của từng người vận hành và dùng giao dịch thử đã được phép để kiểm tra đối soát payOS. [Thiết kế quản trị](THIET_KE_QUAN_TRI.md) · [Nghiệm thu thanh toán](#7-nghiệm-thu-bán-gói-premium)

### Nghiệm thu giao diện quản trị

1. Chạy ứng dụng theo mục 1, đăng nhập bằng tài khoản quản trị của môi trường thử rồi mở [/admin](http://localhost:5173/admin). Kiểm tra vai trò ở cạnh logo và mục **Tổng quan** đang được chọn.
2. Trong thẻ **Đơn đã thanh toán**, chọn **30 ngày qua**, sau đó bấm vào số đơn. Màn hình **Đơn hàng** phải chọn sẵn trạng thái **Đã thanh toán** và ngày bắt đầu tương ứng.
3. Về **Tổng quan**, lần lượt mở **Đơn cần đối soát** và **Lô tạm dừng**. Kiểm tra danh sách và bộ lọc tương ứng. Trong **Cần xử lý**, bấm mã một bản ghi thử để xem chi tiết. Nếu hàng đợi trống, cần thấy **Chưa có mục cần xử lý**.
4. Dùng ô tìm nhanh để tra email thử. Mở tài khoản từ danh sách, sau đó chọn **Đóng chi tiết** để về kết quả. Kiểm tra thêm mục **Nhật ký** với bộ lọc ngày.
5. Thu cửa sổ xuống 390 px. Vuốt thanh điều hướng để đến **Nhật ký**. Mở lại một bản ghi và đóng chi tiết. Nội dung phải vừa màn hình, các bảng nhiều cột cuộn ngang bên trong khung.
6. Đăng nhập bằng tài khoản thử thông thường rồi mở lại /admin. Cần thấy thông báo tài khoản không có quyền quản trị.
7. Với dữ liệu thử đã có bản ghi, xem các bảng ở **Tổng quan**, **Đơn hàng**, **Tài khoản**, **Lô tài liệu** và **Chi tiết lô**. Tiêu đề phải căn trái cùng mép ô dữ liệu. Ở màn hình hẹp, cuộn ngang bảng đơn hàng và kiểm tra số tiền, trạng thái, ngày tạo vẫn nằm dưới đúng tiêu đề.
