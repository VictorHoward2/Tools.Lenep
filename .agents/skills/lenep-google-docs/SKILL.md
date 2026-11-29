---
name: lenep-google-docs
description: Triển khai hoặc kiểm chứng vùng chọn DOM, tọa độ UTF-16, NamedRange, thay nội dung có mục tiêu, kiểu chữ và dấu vân tay toàn tài liệu Google Docs trong LENEP.
---

# Vùng đánh dấu và tính toàn vẹn của Google Docs

Đọc [đặc tả mục 3, 4 và 8](../../../_/yeucau.md). Khi thử trên Google thật, dùng ca mốc 2 trong [kế hoạch](../../../KE_HOACH_PHAT_TRIEN.md).

1. Đọc `includeTabsContent=true`. Dùng cây tab/phân đoạn và khoảng UTF-16 `[startIndex,endIndex)` từ text node chứa chữ gốc. Giữ nguyên chuỗi nguồn khi ánh xạ qua nhiều `TextRun`, đảo biên chọn ngược, xử lý emoji và dấu tổ hợp, cắt ký tự kết thúc đoạn ở cuối. Tách chữ của nhãn/nút khỏi bản đồ. Vùng v1 phải nằm trong một đoạn, mục danh sách hoặc ô đơn giản và rời mọi vùng khác. Chặn cắt ký tự hiển thị, qua đoạn/ô và đối tượng không hỗ trợ.
2. Mỗi `FieldOccurrence` có một tên `NamedRange` riêng sinh từ ID vị trí. Đọc lại tài liệu khi lưu cấu hình, mở lại và sao chép. Đối chiếu tên, đúng tab/phân đoạn logic, một vùng liên tục duy nhất, nội dung và ngữ cảnh. Vùng thiếu, trùng, tách mảnh hay mơ hồ giữ nháp và yêu cầu đánh dấu lại nếu không xác định duy nhất.
3. Lập batch có mục tiêu, theo thứ tự chỉ số giảm dần trong từng tab/phân đoạn, với `requiredRevisionId` của đích. Văn bản mới dùng thuộc tính kiểu chữ ghi được của ký tự đầu vùng. Cảnh báo vùng nhiều kiểu trong xem trước. Kiểm tra lại neo của vùng đã ghi và các vùng giáp nhau. Vị trí chọn giữ hiện tại sinh 0 lệnh ghi, kể cả khi vùng kế bên đổi độ dài.
4. Khi đối chiếu trước/sau sao chép, duyệt cây tab kể cả tab con và mọi phân đoạn đọc được. Giữ ý nghĩa nội dung, kiểu chữ, thứ tự và cấp danh sách, cấu trúc bảng, đối tượng, các mối liên kết và neo. Ánh xạ ID nội bộ thay đổi thành tham chiếu logic, đừng bỏ qua thay đổi ngữ nghĩa. Công bố phạm vi API không thể xác minh.

Ở mốc 2, dùng fixture gồm hai chuỗi `125` chỉ đánh dấu một, emoji, dấu tổ hợp, ranh đậm/thường, danh sách, ô bảng, vùng một ký tự và hai vùng sát nhau. Lưu cấu hình, mở lại, thay ngắn thành dài, lưu bản sao, mở và cập nhật bản sao lần hai. Ghi bằng chứng từ API và liên kết riêng tư có quyền mở. Báo cáo rồi dừng chờ duyệt ở mốc này. Ghi rõ khi kết quả chỉ đến từ fixture mô phỏng.

[Cấu trúc Docs](https://developers.google.com/workspace/docs/api/concepts/structure) · [Tabs](https://developers.google.com/workspace/docs/api/how-tos/tabs) · [NamedRange](https://developers.google.com/workspace/docs/api/how-tos/named-ranges)
