---
name: lenep-save-recovery
description: Triển khai hoặc sửa thao tác lưu LENEP gồm idempotency, xung đột revision, tạo bản sao Drive, mất phản hồi, đối soát, lease, giữ số và xử lý thủ công.
---

# Lưu và đối soát trong LENEP

Đọc [đặc tả mục 6 và ca nghiệm thu 7–10](../../../_/yeucau.md) và phần lưu trong [kế hoạch](../../../KE_HOACH_PHAT_TRIEN.md).

1. Trước tác vụ Google, ghi ý định bền vững với khóa duy nhất `userId + operationKey`, đích, bản xem trước và dữ liệu cố định. Cùng khóa với cùng dữ liệu tiếp tục trả cùng thao tác. Cùng khóa với dữ liệu khác bị từ chối. Dành số trong giao dịch sau khi so phiên bản mốc. Phiên tranh số thua cần duyệt lại bản xem trước.
2. Ghi vào tài liệu hiện có dùng revision đích đã duyệt. Với bản sao, kiểm tra nguồn ngay trước `files.copy`, đặt `operationKey` trong `appProperties` ngay trong yêu cầu tạo, đọc bản sao với toàn bộ tab và đối chiếu dấu vân tay. Khi hợp lệ, dùng `requiredRevisionId` của bản sao. Khi lệch, giữ đầu vào và yêu cầu xem trước lại. Chỉ đưa tệp dở vào thùng rác khi đúng marker, chưa bàn giao, chưa chỉnh sửa tiếp, chính sách đã công bố và có `canTrash`. Nếu thiếu bằng chứng, giữ tệp và hiện liên kết.
3. Ghi dấu mốc trước mỗi yêu cầu có thể làm đổi Google. Mất phản hồi sau khi copy thì đối soát theo marker và `trashed=false`, đọc đủ trang, kiểm tra `incompleteSearch`. Tiếp tục khi có đúng một bản sao xác minh được từ phép tìm đầy đủ. Không thấy hoặc phép tìm chưa đầy đủ thì hiện *Đang xác minh kết quả* và lưu lịch backoff; không tạo bản sao lần nữa khi còn mơ hồ. Nhiều kết quả hoặc hết hạn mức thì chuyển xử lý thủ công. Mất phản hồi sau ghi Docs thì đối chiếu bằng trạng thái trước/sau dự kiến và neo trên đúng đích.
4. Hết `processingLease` cho phép worker khác tiếp quản **cùng** thao tác, dùng phiên bản lease để ngăn worker cũ cập nhật trạng thái DB. Worker mới đối soát lệnh Google có thể đã được gửi. `numberReservation` sống độc lập với lease. Chốt số và kết quả trong cùng giao dịch khi đã xác nhận thành công. Khi phải xử lý thủ công, cho tiếp tục với tệp đã xác minh hoặc hủy và đánh dấu bỏ số, kèm lịch sử. Nếu số `126` bị bỏ thì lần kế tiếp dùng `127`.

Kiểm tra đúp thao tác Lưu, hai phiên tranh `126`, Phụ lục đổi trong cửa sổ sao chép, mất phản hồi cả sau copy và sau ghi Docs, tìm thiếu/nhiều kết quả và worker khởi động lại. Đối chiếu trạng thái UI, DB, mốc số và tệp còn trên Drive.

[Sao chép tệp](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/copy) · [Đối soát danh sách tệp](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list) · [Kiểm soát revision](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/batchUpdate)
