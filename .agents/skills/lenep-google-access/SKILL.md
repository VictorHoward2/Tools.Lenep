---
name: lenep-google-access
description: Triển khai hoặc sửa đăng nhập Google, liên kết tài khoản LENEP, OAuth Drive, Google Picker, dán URL Docs, kiểm tra quyền theo tệp và vòng đời token.
---

# Kết nối Google trong LENEP

Đọc [đặc tả mục 2](../../../_/yeucau.md) và phần quyền Google trong [kế hoạch](../../../KE_HOACH_PHAT_TRIEN.md) khi thay đổi luồng này.

- Tách danh tính đăng nhập LENEP khỏi kết nối Drive. Xác thực ID token phía server, dùng `issuer + sub` để tra danh tính Google. Nếu người dùng muốn liên kết với tài khoản đang có, yêu cầu bằng chứng kiểm soát tài khoản LENEP và tài khoản Google. Email trùng chỉ là gợi ý.
- Cấp `drive.file` qua cùng ứng dụng Google với Picker. `setAppId` nhận số dự án Cloud. Nếu Picker cần access token ở trình duyệt, dùng token ngắn hạn gắn với kết nối của phiên và giữ trong bộ nhớ. Refresh token và client secret ở backend.
- Khi dán URL Google Docs, trích ID và thử đọc bằng kết nối hiện tại. Với `appNotAuthorizedToFile`, mở Picker và yêu cầu chọn đúng ID trước khi thử lại. Khi có bằng chứng tài khoản thiếu quyền đọc, hướng dẫn đổi tài khoản hoặc xin quyền. `404` đơn lẻ có thể là tệp không tồn tại hoặc tài khoản thiếu quyền. Phân biệt cả thao tác hủy Picker và chọn nhầm tệp.
- Đọc, sửa, sao chép và tạo tệp trong thư mục đích là các khả năng riêng. Dùng phản hồi đọc Docs và Drive capabilities thích hợp. Nếu tệp chỉ đọc nhưng sao chép được, hướng dẫn tạo bản sao làm mẫu và giải thích việc lưu cấu hình sẽ ghi neo vào Docs.
- Kiểm tra quyền sở hữu tài nguyên LENEP ở server. Mã hóa token khi lưu, quản lý khóa ngoài DB, giữ refresh token cũ còn hợp lệ nếu phản hồi thiếu token mới và yêu cầu kết nối lại khi quyền đã bị thu hồi. Loại token, bí mật và nội dung hợp đồng khỏi log, fixture và báo cáo. Dùng tên biến môi trường trong tài liệu cấu hình.

Kiểm tra kịch bản hai tài khoản, trùng email, hết hạn access token, refresh thiếu token mới, thu hồi quyền, tệp chỉ đọc và URL chưa được cấp cho ứng dụng. Dùng Google thật để xác nhận trường hợp cấp quyền theo tệp khi phạm vi công việc yêu cầu.

[Google ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) · [Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker) · [Lỗi Drive](https://developers.google.com/workspace/drive/api/guides/handle-errors)
