# Hướng dẫn tự nghiệm thu LENEP v1

Dùng tài liệu giả và tài khoản Google thử. Đánh dấu từng mục khi thấy kết quả trong cột **Cần thấy**. Nếu có lỗi, ghi số bước, thao tác và thông báo hiển thị. Với lỗi lưu, ghi thêm mã thao tác nếu gọi qua API hoặc tên và giờ của dòng trong **Lịch sử cập nhật**.

## 1. Khởi động và đăng nhập

1. Làm theo phần [cấu hình trong README](README.md). Dùng một cơ sở dữ liệu thử riêng và chạy **npm run db:migrate**, sau đó **npm run dev**.
2. Mở [LENEP cục bộ](http://localhost:5173). Tạo tài khoản email/mật khẩu hoặc chọn **Đăng nhập với Google**.
3. Vào **Tài khoản** và kết nối **Google Drive**. Xác nhận tên tài khoản LENEP và tài khoản Drive hiển thị riêng. Chọn **English**, xác nhận nút và thông báo giao diện đổi ngôn ngữ, rồi chuyển lại **Tiếng Việt**.
4. Nếu dùng cấu hình thử sẵn có, có thể khởi động bằng **LENEP_USE_TEST_CONFIG=1 npm run dev**. Chọn **Dùng tài khoản thử** để đi thẳng vào bài tập tài liệu. Dùng luồng OAuth thông thường để nghiệm thu Picker và liên kết tài khoản.

## 2. Chạy hợp đồng từ đầu đến cuối

### Kiểm tra gợi ý ở bước đánh dấu

Rê chuột vào biểu tượng ⓘ cạnh các nhãn như **Tên trường**, **Mã trường** và **Bắt buộc**. Giải thích xuất hiện sau một nhịp ngắn. Bấm biểu tượng để mở ngay, rồi bấm lại, bấm bên ngoài hoặc nhấn **Esc** để đóng. Khi đang mở chú thích **Mã trường**, bấm ⓘ của **Bắt buộc**. Chỉ chú thích **Bắt buộc** được hiển thị và ô chọn giữ nguyên. Dùng **Tab** và **Enter** để kiểm tra bằng bàn phím. Đổi **Nguồn giá trị** để kiểm tra chú thích ở các thiết lập xuất hiện theo từng nguồn.

1. Bôi đen riêng `125` sau **Số hợp đồng**. Cần thấy ô tên đã điền **Số hợp đồng** và kiểu **Số nguyên**. Sửa thử tên hoặc kiểu trước khi chọn **Thêm vị trí**.
2. Thử lần lượt `2026-11-29`, `29/11/2026`, `1.250,50` và `00125`. Cần thấy **Ngày**, **Ngày**, **Số thập phân** và **Văn bản**. Giá trị ngày có dấu gạch chéo được hiểu theo thứ tự ngày/tháng nếu cả hai cách đều hợp lệ. Số mơ hồ như `1.500` được đề xuất là văn bản để bạn chọn lại nếu cần.
3. Thêm nhiều vị trí. **Trường cần thiết lập** phải ở đầu cột bên phải trên màn hình rộng, kể cả khi cuộn nội dung trong cột. Chọn một trường trong danh sách hoặc bấm vùng đã đánh dấu để xem quy tắc của trường đó. Trên màn hình hẹp, dùng **Xem gợi ý trường** sau khi bôi đen.
4. Chọn **Lưu cấu hình**. Cần thấy thông báo thành công và trang **Tài liệu của tôi**. Mở lại tài liệu từ danh sách để nhập dữ liệu. Sau khi lưu bản sao hoặc ghi trực tiếp thành công, cần trở về cùng trang này và thấy liên kết kết quả ở đầu trang.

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

Đặt **Đậm** ở kiểu đậm và **Thường** ở kiểu thường. Có thể thêm một mục danh sách và một ô bảng đơn giản trong tab chính. Dán liên kết vào LENEP hoặc chọn tệp trong Picker. Nếu LENEP yêu cầu cấp quyền theo tệp, chọn đúng tệp đã dán.

| Vùng chọn | Cấu hình cần đặt |
| --- | --- |
| Chỉ chuỗi 125 sau **Số hợp đồng** | Mã **contract**, **Số nguyên**, **Tự tăng +1** |
| Chữ An ở hai dòng | Mã **customer**, **Văn bản**, **Nhập thủ công**. Dùng lại trường ở vị trí thứ hai. |
| Ngày ký | Mã **signed**, **Ngày**, **Nhập thủ công**, hiển thị DD/MM/YYYY |
| Hết hạn | Mã **due**, **Ngày**, **Cộng ngày, tháng hoặc năm**, nguồn **signed**, cộng **12 tháng**, hiển thị DD/MM/YYYY |
| Phí và Thuế | Mã **net** và **tax**, **Số thập phân**, **Nhập thủ công**, định dạng tiếng Anh với 2 chữ số lẻ |
| Tổng USD | Mã **total**, **Số thập phân**, **Công thức số** là **ROUND(net, 2) + ROUND(tax, 2)**, định dạng tiếng Anh, tiền tệ USD |
| Bằng chữ | **Văn bản**, **Đọc số thành chữ**, nguồn **total**, English, USD, viết hoa chữ đầu |
| Cả đoạn [Giữ nguyên] | **Văn bản**, bỏ chọn **Bắt buộc**, tiền tố dấu **[**, hậu tố dấu **]** |

1. Trong lúc đánh dấu, thử bôi đen ngược qua chữ đậm/thường và sửa biên một vùng. Thử xóa vùng rồi **Hoàn tác** và **Làm lại**. Nếu đánh dấu thêm vùng Unicode, hai vùng X/Y hoặc Q, nhập giá trị cho từng trường trước khi xem trước.
2. Chọn **Lưu cấu hình**, rồi mở lại tài liệu từ **Tài liệu của tôi**. Nhập khách hàng **Công ty Ánh Dương**, ngày ký **2025-01-31**, phí **125.10**, thuế **0.20**. Để ghi chú ở **Giữ nội dung hiện tại**.
3. Chọn **Xem trước**. Cần thấy hợp đồng **126**, một giá trị khách hàng áp dụng hai vị trí, hết hạn **31/01/2026**, tổng **125.30**, chữ **One hundred twenty-five US dollars and thirty cents**. Tạo lại bản xem trước với cùng lần cập nhật vẫn thấy **126**.
4. Chọn **Lưu thành tài liệu mới** rồi mở liên kết kết quả. Xác nhận mã đối chiếu vẫn là **125**, ghi chú giữ một cặp dấu, Phụ lục nguyên vẹn và vùng hỗn hợp dùng kiểu chữ của ký tự đầu khi được thay.
5. Chọn **Dùng kết quả cho lần tiếp theo**. Mở **Lịch sử cập nhật** và chọn **Dùng lại dữ liệu** cho lần đã lưu. Duyệt, nhập lại nếu cần rồi chọn **Ghi vào tài liệu hiện có** trên bản sao. Cần thấy đúng tên tài liệu đích và số mới **127** khi dùng cùng chuỗi mẫu. Xác nhận liên kết kết quả vẫn trỏ tới bản sao đó.
6. Bắt đầu một lần mới, chọn **Xuất giá trị trống** cho ghi chú. Bản xem trước phải khóa ghi trực tiếp. Lưu bản sao, rồi dùng bản sao làm nguồn. Cần thấy **Ghi chú** trong danh sách cần đánh dấu lại. Để thử nhiều dòng, dán hai dòng vào một trường văn bản thủ công. Cần thấy lỗi ngay và nội dung đã dán còn trong ô.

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
