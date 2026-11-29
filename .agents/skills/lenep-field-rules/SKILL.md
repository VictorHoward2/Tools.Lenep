---
name: lenep-field-rules
description: Triển khai hoặc sửa bộ quy tắc trường LENEP gồm tham chiếu, trường tùy chọn, công thức Decimal, số thành chữ VI/EN, định dạng và phép tính ngày.
---

# Bộ quy tắc trường LENEP

Đọc [đặc tả mục 5 và ca nghiệm thu 3–6](../../../_/yeucau.md). Backend chốt xem trước. Mỗi trường chọn một nguồn tương thích với kiểu. Lưu tham chiếu bằng ID trường, giữ mã có `0` đầu dưới dạng `string` và tách kết quả tính khỏi chuỗi định dạng. Lưu chuỗi cho giá trị Decimal khi truyền qua JSON.

- Phân biệt giữ hiện tại, gán giá trị và xuất trống thành ba ý định. Giữ hiện tại sinh 0 lệnh ghi và yêu cầu giá trị cụ thể nếu một trường được tham chiếu mà các vị trí cũ khác nhau. Gán giá trị áp định dạng, tiền tố/hậu tố đúng một lần. Xuất trống bỏ cả hai và chỉ cho ghi vào mẫu nếu còn điền lại được. Khi bản sao có vùng trống được dùng làm mẫu, chỉ rõ vị trí cần đánh dấu lại. Trường số thiếu giá trị trong công thức là lỗi. Nhập chuỗi nhiều dòng báo lỗi và giữ dữ liệu để sửa.
- Dùng parser với danh sách hàm/toán tử được phép, kiểu và đồ thị phụ thuộc. Trả đường dẫn vòng lặp. `^` kết hợp phải và có ưu tiên cao hơn dấu âm bên trái. `QUOTIENT` cắt về 0, `MOD(a,b)=a-QUOTIENT(a,b)*b` và `ROUND` dùng `ROUND_HALF_UP` với mặc định 0 chữ số lẻ. Giới hạn độ dài, độ sâu, số mũ và độ chính xác. Chặn lỗi miền tính, tham chiếu sai và gán thập phân cho `int` khi chưa có phép chuyển đổi.
- Dùng cùng giá trị đã chốt cho tiền dạng số và `WORDS` tiền tệ. Tách cấu hình VI/EN cho giao diện, định dạng và đọc số. Kiểm tra cả số thường, số âm, số thập phân, VND/USD và các biến thể tiếng Việt theo đặc tả.
- Lưu ngày dạng `YYYY-MM-DD`. Lấy ngày `TODAY()` theo múi giờ người dùng khi bắt đầu lần cập nhật và dùng ngày đó cho mọi lần xem trước/lưu của lần cập nhật. Cộng tháng hoặc năm thì kẹp xuống ngày cuối tháng đích nếu cần.

Chạy lại các ví dụ biên trong đặc tả, gồm `2^3^2=512`, `-2^2=-4`, số âm khi chia dư và làm tròn, `0.1+0.2=0.3`, tổng khoản đã làm tròn, ngày nhuận và lưu sau nửa đêm. Khi đổi ngữ nghĩa quy tắc, ghi phiên bản và bảo đảm bản xem trước đã chốt vẫn được diễn giải đúng.
