# Báo cáo nghiệm thu LENEP v1

Mã nguồn v1 có giao diện VI/EN, tài khoản và kết nối Drive riêng, danh sách tài liệu, trình đánh dấu, bộ quy tắc trường, bản nháp, xem trước, lịch sử, hai chế độ lưu và worker đối soát trên PostgreSQL. Hướng dẫn cho người nghiệm thu nằm trong [hướng dẫn từng bước](HUONG_DAN_NGHIEM_THU.md).

## Kiểm tra trên Google thật

- Chạy luồng HTTP của LENEP với PostgreSQL và fixture hợp đồng riêng. Thử cùng mã thao tác hai lần và cùng mã với nội dung lưu khác. Cùng ý định trả về cùng thao tác. Ý định khác bị từ chối.
- Tạo bản sao với hợp đồng số **126**, hai vị trí tên khách hàng đồng nhất, hết hạn **31/01/2026**, tổng **125.30** và tiền bằng chữ tiếng Anh cùng giá trị. Dùng lại đầu vào thủ công qua lịch sử, nhận bản sao làm nguồn rồi ghi số **127** vào chính bản sao. Chuỗi **125** ngoài vùng và ghi chú giữ nguyên.
- Thử xuất trống. Backend từ chối ghi trực tiếp vì mất neo, cho phép tạo bản sao, rồi chỉ rõ vị trí phải đánh dấu lại khi chọn dùng bản sao làm mẫu.
- Chạy riêng ca bảo toàn tài liệu với mười neo ở cả hai lượt, gồm emoji, dấu tổ hợp, ranh chữ đậm/thường, vùng một ký tự, hai vùng kề nhau, danh sách và ô bảng. Phần khung, Phụ lục, tab con, đầu trang, chân trang, ảnh nội tuyến và bảng gộp ô được đối chiếu qua cấu trúc và thuộc tính API trả về. Bản sao trước ghi có cùng dấu vân tay ngữ nghĩa với nguồn.
- Đăng ký tài khoản mật khẩu trùng email với danh tính Google trên cơ sở dữ liệu thử. Hai tài khoản giữ danh tính, phiên và danh sách riêng.

Bằng chứng API và liên kết riêng nằm trong `.lenep/v1-google-evidence.json` và `.lenep/google-evidence.json`. Quyền mở tệp phụ thuộc tài khoản thử trên Google.

## Kiểm thử tự động và mô phỏng

| Nhóm | Kết quả |
| --- | --- |
| Build và kiểm thử Node.js | `npm run build` thành công. 21/21 ca đạt khi chạy với PostgreSQL và khóa mã hóa thử. |
| Quy tắc trường | Decimal và các ví dụ toán học bắt buộc, vòng lặp có đường dẫn, tiền Việt/Anh, VND/USD, cuối tháng, năm nhuận, nửa đêm, mã giữ số 0 đầu, dán nhiều dòng và lọc dữ liệu lịch sử. |
| PostgreSQL và đối soát | Hai phiên tranh 126, thao tác trùng, Phụ lục đổi giữa cửa sổ sao chép, mất phản hồi copy và Docs, kết quả tìm chưa đầy đủ hoặc nhiều bản sao, backoff, nhận lại lease, giữ và chốt số hoặc đánh dấu bỏ. |
| Token | Token được mã hóa. Hai lần làm mới thiếu refresh token mới vẫn dùng token cũ. Mô phỏng `invalid_grant` chuyển sang cần kết nối lại. |
| Production và khôi phục mật khẩu | Fastify phục vụ bản build và API cùng origin. SMTP giả lập cục bộ nhận liên kết thật của ứng dụng, token dùng một lần, mật khẩu cũ và các phiên trước bị thu hồi. |

## Phần cần xác nhận khi bàn giao

- Quyền mở localhost trong công cụ trình duyệt chưa được cấp. Cần xác nhận thao tác bôi đen trực tiếp, Picker, OAuth tương tác và luồng quyền bằng tài khoản Google thứ hai theo hướng dẫn. Đường đọc tệp chỉ xem yêu cầu chế độ không kèm đề xuất, phù hợp quyền Google của người xem. [Chế độ xem đề xuất](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents#SuggestionsViewMode)
- Bản xem trước kiểm tra cấu trúc và thuộc tính ảnh do API trả về. Byte ảnh, phân trang và dữ liệu Google không trả về nằm ngoài phần đối chiếu. Người nghiệm thu có thể mở kết quả trong Google Docs để kiểm tra trực quan.
- Với bản sao xung đột, LENEP giữ tệp và hiện liên kết. Khả năng `canTrash` chưa đủ để xác minh việc đưa vào thùng rác an toàn trước chỉnh sửa đồng thời. Bản hiện tại chưa xác lập được thao tác Drive REST có điều kiện để chứng minh tệp còn ở trạng thái bản sao gốc ngay tại thời điểm dọn. [Drive files.update](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/update)
