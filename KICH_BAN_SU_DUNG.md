# Kịch bản sử dụng LENEP

Danh mục mô tả các luồng của LENEP v1 và những nhánh làm thay đổi thao tác hoặc kết quả. Một lần làm hợp đồng, báo giá hoặc biên bản có thể đi qua nhiều kịch bản. Các số mục giúp đối chiếu từng bước khi thiết kế phiên bản tiếp theo.

Người thiết lập mẫu chọn vị trí và quy tắc một lần. Người cập nhật mở mẫu, nhập dữ liệu còn thiếu, duyệt và lưu. Đây là hai vai trò trong quy trình, một người có thể làm cả hai. Luồng tạo mẫu lần đầu là **Chọn tài liệu → Đánh dấu → Lưu mẫu → Mở lại từ thư viện**. Khi mẫu đã sẵn sàng, luồng lặp lại là **Mở mẫu → Nhập dữ liệu → Xem trước → Lưu → Mở kết quả**.

## Tài khoản và kết nối Google

### 01. Tạo tài khoản bằng email hoặc đăng nhập lại

1. Mở LENEP, chọn **Tạo tài khoản**, nhập email và mật khẩu từ 12 ký tự rồi gửi.
2. Nếu email đã có tài khoản mật khẩu, về **Đăng nhập** hoặc chọn **Quên mật khẩu**. Với tài khoản đã có, nhập email và mật khẩu tại màn hình đăng nhập.
3. Mở **Tài khoản** để kiểm tra email LENEP. Tài khoản mới có thư viện và lịch sử trống. Chọn **Đăng xuất** để kết thúc phiên rồi đăng nhập lại khi cần.

### 02. Đăng nhập bằng Google hoặc liên kết với tài khoản LENEP có sẵn

1. Nếu dùng danh tính Google để vào LENEP, chọn **Đăng nhập với Google**, chọn tài khoản tại Google rồi quay về LENEP.
2. Nếu muốn dùng Google để đăng nhập vào tài khoản email LENEP đang có, đăng nhập bằng mật khẩu trước. Vào **Tài khoản → Liên kết đăng nhập Google** và xác nhận trên Google.
3. Khi email trùng, việc gộp danh tính cần thao tác liên kết chủ động. Nếu danh tính Google đã liên kết ở tài khoản LENEP khác, giao diện báo lỗi. Nếu hủy tại Google, bắt đầu lại từ nút tương ứng.

### 03. Đặt lại mật khẩu

1. Chọn **Quên mật khẩu**, nhập email và gửi. Khi hệ thống đã cấu hình SMTP, tài khoản mật khẩu phù hợp sẽ nhận được thư.
2. Mở liên kết trong vòng 30 phút, nhập mật khẩu mới và đăng nhập lại.
3. Nếu liên kết đã dùng hoặc đã hết hạn, yêu cầu liên kết mới. Mật khẩu cũ và các phiên trước bị thu hồi sau khi đặt lại thành công.

### 04. Kết nối, đổi hoặc ngắt Google Drive

1. Từ **Tài khoản** hoặc màn hình mở tài liệu, chọn **Kết nối Google Drive**. Chọn tài khoản Google có quyền với các tệp cần làm, rồi cấp quyền Drive theo từng tệp.
2. Kiểm tra địa chỉ dùng cho Drive trong **Tài khoản**. Đăng nhập LENEP và kết nối Drive là hai thao tác riêng, có thể dùng hai danh tính khác nhau.
3. Dùng **Đổi kết nối Google Drive** hoặc **Ngắt kết nối** khi cần. Nếu quyền đã bị thu hồi hoặc thao tác lưu yêu cầu kết nối lại, chọn đúng tài khoản Drive gắn với tài liệu đó. LENEP tự làm mới token khi Google còn cho phép.

### 05. Đổi ngôn ngữ, múi giờ và xem trợ giúp

1. Dùng nút đổi **Tiếng Việt/English** để đổi giao diện. Thiết lập đọc số và định dạng dữ liệu nằm trong từng trường.
2. Vào **Tài khoản → Múi giờ**, nhập tên múi giờ IANA, ví dụ `Asia/Bangkok`, rồi chọn **Lưu múi giờ**. Sửa lại nếu báo mã không hợp lệ.
3. Mở **Lần mới** để áp dụng múi giờ cho lần cập nhật mới. Xem **Hướng dẫn** hoặc mở chú thích ⓘ ngay cạnh trường nếu cần giải thích thao tác.

## Mở và quản lý tài liệu

### 06. Thêm Google Docs bằng liên kết hoặc Picker

1. Vào **Tài liệu của tôi → Thêm tài liệu**, hoặc chọn **Đổi tài liệu** nếu đang mở tệp khác.
2. Dán URL Google Docs rồi bấm **Mở tài liệu**, hoặc chọn **Chọn từ Drive** và xác nhận tệp trong Google Picker.
3. Nếu dán URL của tệp chưa cấp cho LENEP, chọn **Chọn đúng tệp trong Picker** và chọn chính tệp đó. Nếu chọn nhầm, thử lại. Hủy Picker để quay về bộ chọn.
4. Khi mở được, LENEP thêm tệp vào thư viện. Tài liệu chưa có cấu hình vào bước đánh dấu. Mẫu có neo hợp lệ thường mở vào bước nhập dữ liệu. Nháp đánh dấu còn khớp hoặc neo cần sửa sẽ mở bước thiết lập.

### 07. Xử lý sai liên kết, thiếu quyền hoặc tệp không còn dùng được

1. Nếu URL sai, sửa bằng liên kết Google Docs. Với tệp sai loại hoặc đã vào thùng rác, chọn một Google Docs đang hoạt động.
2. Nếu Picker đã chọn đúng mà vẫn thiếu quyền đọc, kiểm tra quyền của tài khoản Drive và xin quyền hoặc kết nối lại đúng tài khoản. Sau đó mở lại tệp.
3. Nếu tệp chỉ đọc có cấu hình với neo hợp lệ và được phép sao chép, nhập dữ liệu, xem trước rồi lưu bản sao. Nếu chỉ có quyền sửa, ghi trực tiếp khi đủ điều kiện. Nếu chỉ đọc và Google cấm sao chép, cần xin quyền phù hợp để tiếp tục.

### 08. Tạo mẫu từ tài liệu chỉ đọc chưa có cấu hình

1. Mở Google Docs chỉ đọc qua thư viện, URL hoặc Picker. Nếu Google cho sao chép, chọn **Tạo bản sao để đánh dấu**.
2. Duyệt bản xem trước, đặt tên và thư mục nếu cần, rồi chọn **Tạo bản sao**.
3. Chọn **Dùng kết quả cho lần tiếp theo**. Mở bản sao có quyền sửa, đánh dấu và lưu cấu hình trên bản sao.

### 09. Tìm, sắp xếp, đổi tên hiển thị và gỡ tài liệu

1. Vào **Tài liệu của tôi**, tìm theo tên gốc hoặc tên hiển thị. Sắp xếp theo tên hoặc lần sử dụng gần nhất.
2. Bấm tên để mở. Để đổi tên trong danh sách, mở nút ba chấm của dòng, chọn **Đổi tên hiển thị**, nhập tên và lưu.
3. Chọn **Gỡ khỏi LENEP** và xác nhận khi muốn bỏ mục khỏi thư viện. Tệp vẫn mở được trên Drive. Có thể thêm lại qua URL hoặc Picker.

## Tạo và bảo trì mẫu

### 10. Đánh dấu vị trí bằng bôi đen, chạm hoặc tìm chữ

1. Mở tài liệu có quyền sửa, chọn tab chứa phần cần điền. Mỗi cấu hình đánh dấu trong một tab.
2. Trên máy tính, bôi đen đúng giá trị trong một đoạn, mục danh sách hoặc ô bảng đơn giản. Trên màn hình hẹp, có thể chọn **Xem phần đã chọn** sau khi bôi đen.
3. Với **Chạm để chọn**, chạm đoạn, từ đầu và từ cuối rồi bấm **Dùng phần đã chọn**. Với một từ, chạm từ đó rồi xác nhận. Với **Tìm chữ**, nhập nội dung, bấm **Tìm** và chọn kết quả dựa trên ngữ cảnh.
4. Kiểm tra phần chữ được chọn. Nếu bôi xuyên đoạn, xuyên ô, đè vùng khác hoặc dính đối tượng ngoài phạm vi, thu lại vùng rồi thử. Với tiếng Việt tổ hợp, emoji, vùng một ký tự hoặc qua nhiều kiểu chữ, duyệt chính xác chuỗi hiển thị trước khi thêm.

### 11. Tạo trường mới hoặc liên kết nhiều vị trí

1. Với vùng đang chọn, chọn tạo trường mới hoặc dùng trường đã có. Kiểm tra tên và kiểu gợi ý. Nếu giá trị như `00125` là mã định danh, dùng **Văn bản** để giữ số 0 đầu.
2. Nếu cùng dữ liệu xuất hiện ở nhiều nơi, mở **Chỗ có cùng nội dung**, đọc ngữ cảnh rồi tích từng vị trí. Có thể chọn tất cả và bỏ những chỗ khác nghĩa. Các ô thêm mặc định bỏ chọn. Tìm và gợi ý trùng trong tab hiện tại, có phân biệt hoa, thường và dấu.
3. Bấm **Thêm trường** hoặc **Thêm vị trí** nếu dùng trường đã có. Nếu chọn nhiều chỗ, bấm **Thêm n vị trí**. Chọn trường để kiểm tra các vùng liên kết. Khi điền dữ liệu, các vị trí đó dùng chung một giá trị.

### 12. Thiết lập kiểu dữ liệu, nguồn và định dạng trường

1. Chọn trường trong **Chọn trường** hoặc bấm trực tiếp vùng đánh dấu. Chỉnh tên và trạng thái **Bắt buộc**. Mở **Định dạng và mã trường**, dùng mã duy nhất và đặt cách hiển thị, tiền tố, hậu tố theo kiểu trường.
2. Mở **Cách điền** và chọn một nguồn phù hợp với loại dữ liệu. Tiếp tục chọn trường nguồn, nhập biểu thức hoặc đặt tham số khi giao diện yêu cầu.
3. Nếu dùng tham chiếu hoặc công thức, kiểm tra mã, kiểu trường và quan hệ phụ thuộc. Sau khi lưu cấu hình, nhập dữ liệu giả và xem trước để kiểm chứng kết quả.

| Kiểu | Các nguồn có thể chọn | Thao tác khi cấu hình |
| --- | --- | --- |
| Văn bản | Nhập thủ công, tham chiếu văn bản, đọc số thành chữ | Chọn trường nguồn. Với đọc số, chọn VI/EN, đọc số thường hoặc theo VND/USD tương ứng nguồn, và các tùy chọn cách đọc nếu cần. |
| Số nguyên | Nhập thủ công, tham chiếu số, công thức số, tự tăng +1 | Chọn nguồn hoặc lập biểu thức. Với tự tăng, kiểm tra các vị trí ban đầu có cùng một số để lấy mốc. |
| Số thập phân | Nhập thủ công, tham chiếu số, công thức số | Chọn định dạng VI/EN, nhóm hàng nghìn, số chữ số lẻ hoặc tiền tệ theo nhu cầu. Công thức dùng giá trị Decimal trước định dạng. |
| Ngày | Nhập thủ công bằng ô ngày, ngày hiện tại, tham chiếu ngày, cộng ngày/tháng/năm | Chọn nguồn ngày, đơn vị và số lượng cần cộng, rồi chọn định dạng hiển thị. Ví dụ 31/01/2024 cộng một tháng thành 29/02/2024. |

### 13. Chỉnh phạm vi, tách trường hoặc xóa vị trí

1. Mở **Vị trí của trường này** và chọn dòng để tới vùng tương ứng.
2. Chọn **Đổi phần đánh dấu**, chọn lại chữ rồi bấm **Lưu phần đánh dấu**. Với trường có nhiều vị trí, dùng **Tách thành trường riêng** nếu một chỗ cần dữ liệu khác. Dùng **Xóa vị trí** khi chỗ đó không còn cần cập nhật.
3. Dùng **Hoàn tác** hoặc **Làm lại** để kiểm tra thay đổi trong phiên. Chọn trường và kiểm tra lại liên kết trước khi lưu.

### 14. Lưu cấu hình, tiếp tục nháp hoặc đánh dấu lại

1. Thêm hoặc hủy vùng đang chọn rồi bấm **Lưu mẫu**. LENEP ghi neo vị trí vào Google Docs. Khi thấy thông báo thành công và thư viện, mở lại mẫu để vào bước nhập.
2. Để chỉnh mẫu, mở **Tùy chọn → Đánh dấu lại**. Chờ **Đã lưu nháp** nếu muốn quay lại sau. Nháp đánh dấu được khôi phục khi còn khớp phiên bản tài liệu.
3. Nếu đang chỉnh và muốn chạy mẫu hiện hành, chọn **Dùng mẫu đã lưu** khi nút khả dụng. Để dùng chỉnh sửa cho các lần sau, bấm **Lưu mẫu**.
4. Nếu tài liệu hoặc cấu hình đã đổi trong lúc thiết lập, mở lại, đối chiếu các vùng và lưu lại sau khi sửa. Cấu hình mới chỉ được dùng sau khi lưu thành công.

### 15. Sửa neo thiếu, mơ hồ hoặc bị mất sau khi xuất trống

1. Mở mẫu. Khi thấy **Vị trí cần đánh dấu lại**, kiểm tra tên các vùng được liệt kê trên bản tài liệu hiện tại.
2. Chọn lại đúng phần chữ rồi liên kết với trường tương ứng. Nếu vùng đã xuất trống, có thể cần đặt lại một giá trị giữ chỗ trong Google Docs có quyền sửa trước khi mở lại để đánh dấu.
3. Lưu cấu hình, mở lại và xem trước. Kiểm tra mỗi thay đổi có đúng ngữ cảnh, nhất là khi cùng chuỗi xuất hiện ở nhiều chỗ.

## Nhập dữ liệu và duyệt kết quả

### 16. Chạy mẫu đã có hoặc bắt đầu lần mới

1. Mở mẫu từ thư viện. Nếu có lần cập nhật chưa xong, LENEP mở nháp gần nhất. Chờ báo **Đã lưu nháp** trước khi tải lại để thử tiếp tục.
2. Nhập các trường bắt buộc. Bấm tên trường để xem các vị trí liên kết và dùng khung **Tài liệu** trên điện thoại để kiểm tra ngữ cảnh.
3. Mở **Trường tự động** nếu muốn xem quy tắc đang dùng. Với mẫu không có dữ liệu bắt buộc nhập tay, có thể bấm **Xem trước** ngay.
4. Chọn **Tùy chọn → Lần mới** nếu muốn bắt đầu một lần cập nhật riêng với đầu vào mới và ngày mới.

### 17. Giữ nội dung, điền giá trị hoặc xuất trống trường tùy chọn

1. Mở **Trường tùy chọn** hoặc chọn cách cập nhật trong trường tự động tùy chọn.
2. Chọn **Giữ nội dung hiện tại** để giữ nguyên vùng và định dạng đang có. Chọn **Gán giá trị** để nhập giá trị hoặc để nguồn tự động tính. Chọn **Xuất giá trị trống** để bỏ cả chữ và tiền tố/hậu tố trên bản sao.
3. Nếu trường được tham chiếu đang trống hoặc các vị trí giữ nguyên có giá trị khác nhau, gán một giá trị cụ thể trước khi xem trước. Với xuất trống, giao diện khóa ghi trực tiếp. Nếu cần tiếp tục dùng vùng đó trên bản sao, thực hiện mục 15.

### 18. Sửa lỗi nhập và quy tắc tự động

1. Nếu thiếu giá trị bắt buộc, sai định dạng số/ngày, hoặc dán nhiều dòng, kiểm tra thông báo tại trường. Chuỗi nhiều dòng vẫn nằm trong ô để sửa. Giá trị thủ công hỗ trợ một dòng, tối đa 2.000 ký tự.
2. Nếu lỗi từ tham chiếu sai kiểu, công thức vòng lặp, phép tính không hợp lệ hoặc kết quả lẻ cho trường số nguyên, mở lại thiết lập trường, sửa quy tắc và lưu cấu hình. Ví dụ dùng `ROUND(net, 2) + ROUND(tax, 2)` khi muốn cộng hai khoản sau khi làm tròn riêng.
3. Xem trước lại. Với tiền bằng chữ, so với số tiền đã làm tròn. Với **Ngày hiện tại**, xem ngày đã chốt của lần cập nhật. Với **Tự tăng +1**, kiểm tra số dự kiến và xử lý nếu các vị trí của mốc ban đầu có số khác nhau.

### 19. Xem trước và sửa trước khi lưu

1. Bấm **Xem trước**. Kiểm tra từng dòng trước/sau theo trường và vị trí. Bật **Hiện vị trí giữ nguyên** nếu cần kiểm tra vùng không đổi.
2. Xem ngày đã chốt, số dự kiến, các vùng xuất trống và thông báo kiểu chữ. Nếu vùng có nhiều kiểu chữ, chữ thay thế dùng kiểu của ký tự đầu vùng. Google Docs quyết định phân trang. Phạm vi kiểm tra qua API có giới hạn với nội dung ảnh và dữ liệu Google không trả về.
3. Chọn **Sửa dữ liệu** khi cần chỉnh, sau đó tạo bản xem trước mới. Xem trước lại trong cùng lần cập nhật giữ ngày và số dự kiến khi chưa xảy ra tranh số.
4. Chọn hình thức lưu sau khi duyệt. Nếu không có thay đổi nội dung và chọn ghi trực tiếp, lịch sử có thể hiển thị **Đã giữ nguyên tài liệu**.

## Lưu và sử dụng kết quả

### 20. Lưu thành Google Docs mới

1. Chọn **Lưu thành tài liệu mới** và gõ tên riêng hoặc để trống để dùng tên gợi ý.
2. Để trống thư mục để lưu vào **Drive của tôi**, hoặc mở **Chọn thư mục khác** và dùng Picker chọn thư mục có quyền thêm tệp.
3. Bấm **Tạo bản sao**. LENEP đối chiếu phiên bản nguồn, bản sao và kết quả ghi rồi chuyển về thư viện khi hoàn tất.
4. Mở liên kết kết quả. Duyệt nội dung, kiểm tra phần khung và tab phụ, rồi kiểm tra tệp nằm đúng thư mục.

### 21. Ghi vào tài liệu đang mở

1. Trong bản xem trước, chọn **Ghi vào tài liệu hiện có** khi có quyền sửa và cấu hình hợp lệ, đồng thời không có vùng xuất trống.
2. Kiểm tra tên đích rồi bấm **Ghi vào tài liệu này**. LENEP ghi theo phiên bản đã duyệt.
3. Mở kết quả và kiểm tra URL trỏ đúng tệp đang mở ban đầu. Thử mở mẫu lần nữa để kiểm tra các neo còn dùng được.

### 22. Xem lịch sử, dùng kết quả hoặc dùng lại dữ liệu

1. Vào **Lịch sử cập nhật**, mở tên lần lưu để xem chế độ, trạng thái, thời điểm, số liên quan và liên kết Google Docs khi có.
2. Chọn **Dùng kết quả cho lần tiếp theo** nếu muốn lấy tệp kết quả làm nguồn cho lần mới. Bản sao được thêm vào thư viện với cấu hình liên quan khi còn đủ điều kiện.
3. Chọn **Dùng lại dữ liệu** ở một lần hoàn tất nếu muốn nạp đầu vào. LENEP dùng tài liệu đang mở nếu cùng chuỗi mẫu, hoặc quay về nguồn của lần lưu.
4. Kiểm tra thông báo các trường bị bỏ qua do đã xóa, đổi kiểu hoặc đổi nguồn. Bổ sung đầu vào rồi xem trước để tính lại trường tự động.

## Gián đoạn và phục hồi khi lưu

### 23. Nguồn, cấu hình hoặc quyền thay đổi sau khi duyệt

1. Nếu LENEP báo xung đột, mở lại tài liệu, kiểm tra neo và xem trước mới với đầu vào còn lưu. Nếu quyền sao chép hoặc quyền thư mục đổi, xin lại quyền hoặc chọn đích được phép.
2. Nếu bản sao khác nguồn đã duyệt, chẳng hạn Phụ lục đổi trong lúc sao chép, LENEP dừng ghi vào bản sao và giữ tệp để kiểm tra qua liên kết khi có.
3. Nếu thao tác đã giữ số và chuyển sang **Cần xử lý thủ công** do xung đột, xử lý số đã giữ theo mục 26 trước khi tạo lần lưu mới.

### 24. Nhấn lưu lặp hoặc hai phiên cùng dự kiến một số

1. Nếu nhấn lặp cùng một ý định lưu, xem trạng thái của thao tác đã được tiếp nhận. Khi tải lại trang, mở **Lịch sử cập nhật** để theo dõi.
2. Nếu hai phiên đều xem trước số `126`, phiên giữ được số đi tiếp. Phiên còn lại cần tạo bản xem trước mới để thấy số khả dụng mới rồi duyệt lại.
3. Đối chiếu lịch sử. Mỗi số đã giữ gắn với thao tác tương ứng. LENEP chốt số sau khi xác nhận lưu thành công.

### 25. Mất phản hồi khi tạo bản sao hoặc ghi Google Docs

1. Khi thấy **Đang xử lý** hoặc **Đang xác minh kết quả**, mở lịch sử để theo dõi thao tác hiện có. Tải lại trang hoặc máy chủ khởi động lại vẫn có thể tiếp tục theo dõi từ lịch sử.
2. LENEP tìm lại bản sao thuộc thao tác hoặc đối chiếu kết quả ghi. Khi tìm chưa đủ, hệ thống thử lại với khoảng chờ tăng dần. Khi xác nhận được, mở kết quả đã hoàn tất từ lịch sử.
3. Nếu thông báo yêu cầu Drive, kết nối lại đúng tài khoản. Nếu tìm nhiều bản sao hoặc hết lượt đối soát, mở chi tiết **Cần xử lý thủ công**.

### 26. Đối soát thủ công hoặc hủy và bỏ số

1. Mở thao tác trong **Lịch sử cập nhật**. Xem tên, số đã giữ và các liên kết tệp có sẵn.
2. Nếu nút **Đối soát tiếp với tệp này** khả dụng, kiểm tra và chọn đúng tệp trong các kết quả rồi tiếp tục. Kiểm tra lại trạng thái sau khi LENEP đối chiếu.
3. Nếu quyết định dừng hoặc xung đột khiến thao tác không thể tiếp tục, chọn **Hủy và đánh dấu bỏ số** rồi xác nhận. Lịch sử ghi số đã bỏ và tệp hiện có được giữ. Lần sau dùng số khả dụng tiếp theo.

## Cơ hội tự động hóa cho phiên bản tiếp theo

| Công việc đang lặp lại | Thay đổi có thể thử | Kịch bản liên quan |
| --- | --- | --- |
| Tìm lại mẫu và nhập các giá trị quen thuộc | Mở lần mới từ mẫu ngay trong thư viện, nạp bộ đầu vào đã chọn, làm nổi bật các trường còn thiếu | 09, 16–18, 22 |
| Đặt tên và chọn thư mục cho mỗi bản sao | Lưu mặc định theo mẫu, tạo tên từ các trường như số hợp đồng và khách hàng, hiện tên và đích ngay khi duyệt | 19–20 |
| Tìm và gắn nhiều vùng khi tạo mẫu | Gợi ý các vùng theo nhãn và ngữ cảnh, cho duyệt nhiều vị trí trên cùng màn hình | 10–15 |
| Chuẩn bị nhiều tài liệu từ nguồn dữ liệu có cấu trúc | Nhập dòng từ Google Sheets hoặc CSV, ánh xạ cột với trường, kiểm tra lỗi và xem trước trước khi lưu theo lô | 16–21, 24 |
| Quay lại kiểm tra lưu hoặc phục hồi | Hiển thị thao tác đang xử lý sau khi mở lại LENEP, đưa ra hành động phù hợp với trạng thái và liên kết tới đích | 22–26 |

Các bước cần quyền hoặc quyết định của người dùng gồm cấp quyền Google, duyệt các vùng đánh dấu theo ngữ cảnh, xác nhận tài liệu đích khi ghi trực tiếp và chọn tệp hoặc bỏ số khi kết quả lưu mơ hồ.

## Nghiệm thu danh mục

1. Dùng Google Docs giả với hai chỗ cùng tên khách hàng, một chỗ trùng chữ nhưng khác nghĩa, một số tự tăng và một tab Phụ lục. Thực hiện mục 06, 10–12 và 14. Kết quả đúng là mẫu mở lại ở bước nhập và chỉ các vị trí đã chọn thuộc cùng trường.
2. Thực hiện mục 16–20. Kết quả đúng là dữ liệu nhập một lần điền các vị trí liên kết, bản xem trước hiện số dự kiến, bản sao có liên kết và Phụ lục giữ nội dung.
3. Thực hiện mục 22 rồi 21 trên bản sao. Kết quả đúng là URL đích giữ nguyên khi ghi trực tiếp, số tiếp tục tăng và mẫu vẫn mở lại được. Thử mục 17 với giá trị trống để thấy ghi trực tiếp bị khóa.
4. Thử các nhánh quyền bằng tệp giả có quyền đọc, sửa và sao chép khác nhau, rồi chạy các tình huống lưu gián đoạn theo hướng dẫn nghiệm thu. Kết quả đúng là thao tác dừng hoặc tiếp tục theo từng nhánh, lịch sử phản ánh đúng kết quả và số đã giữ, đã chốt hoặc đã bỏ. [Hướng dẫn tự nghiệm thu LENEP v1](HUONG_DAN_NGHIEM_THU.md)

Ở môi trường phát triển đã bật chế độ thử, có thể chọn **Dùng tài khoản thử** rồi **Mở hồ sơ kiểm chứng** nếu fixture đã được chuẩn bị. Với phần OAuth, Picker và SMTP, dùng các dịch vụ đã cấu hình và tài khoản thử để xác nhận. Dấu hiệu đạt trên điện thoại thật là cấp quyền Google xong quay lại LENEP, Picker mở đúng tệp, thao tác chạm chọn đúng cụm, và bản sao mở được từ liên kết kết quả. Kiểm tra email đạt khi liên kết nhận được dùng một lần và mật khẩu mới đăng nhập được.

Tham chiếu trong kho mã. [Đặc tả v1](_/yeucau.md) · [Giao diện làm việc](src/web/main.tsx) · [Tài khoản, thư viện và lịch sử](src/web/portal.tsx) · [Quy tắc trường](src/core/fields.ts) · [Mở tệp, nháp và mẫu](src/server/documents.ts) · [Đối soát lưu](src/server/save-queue.ts) · [Báo cáo nghiệm thu](BAO_CAO_NGHIEM_THU.md)
