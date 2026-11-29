# Báo cáo kiểm chứng LENEP · Mốc 2

## Kết quả trên Google Docs thật

Đã tạo fixture hợp đồng với dữ liệu giả trong một thư mục thử riêng trên My Drive. Google trả `404` cho tài liệu và thư mục trong cấu hình ban đầu khi dùng kết nối `drive.file`. Tài liệu gốc được chỉ định và quyền chia sẻ hiện có được giữ nguyên.

| Kiểm tra | Kết quả |
| --- | --- |
| Lưu cấu hình và đọc lại | Kiểm tra 10 neo duy nhất, liên tục và khớp nội dung/ngữ cảnh. Fixture có hai chuỗi `125`, emoji, dấu tổ hợp tiếng Việt, vùng giao chữ đậm/thường, danh sách, bảng đơn giản, vùng một ký tự và hai vùng liền kề. |
| Tạo bản sao | Đọc toàn bộ tab với `includeTabsContent=true`. Dấu vân tay trước khi ghi của bản sao trùng với tài liệu đã xem trước. Nhánh ghi dùng revision của chính bản sao. |
| Cập nhật lần 1 | Đổi số hợp đồng thành `126` và đổi các giá trị ngắn thành chuỗi dài hơn. Hai vị trí tên khách hàng dùng cùng một đầu vào. Văn bản thay thế vùng hỗn hợp giữ kiểu đậm của ký tự đầu. |
| Mở lại và cập nhật lần 2 | Đổi số hợp đồng thành `127` và cập nhật bản sao bằng `requiredRevisionId`. `125` thứ hai giữ nguyên. Thay đổi độ dài vùng trái cạnh vùng phải giữ nguyên cho kết quả đúng và 10 neo khớp vị trí dự kiến. |
| Tính toàn vẹn | So sánh chữ và kiểu ngoài vùng, cấu trúc danh sách và bảng, toàn bộ Phụ lục và tab con trước và sau ghi. Google tự kéo kiểu chữ của vùng cuối đoạn sang ký tự xuống dòng. Batch hiện phục hồi kiểu gốc của ký tự này, đã được kiểm chứng lại. |

Bằng chứng máy đọc được nằm tại `.lenep/google-evidence.json`. Liên kết nguồn, bản sao và thư mục riêng được ghi trong tệp đó, cùng dấu vân tay SHA-256, giá trị thử và các tọa độ sau mỗi lần ghi. Liên kết mở bằng tài khoản Google thử có quyền.

## Kiểm thử mã và giới hạn

- `npm test` đạt 6 ca, gồm UTF-16 qua nhiều TextRun, cắt ký tự tổ hợp/emoji, chồng lấn, ngữ cảnh neo, vùng liền kề không ghi, thay đổi tab phụ, revision cũ và mô phỏng mất phản hồi khi tạo bản sao. `npm run build` thành công.
- Máy chủ trả HTTP 200 và thử thành công luồng HTTP kết nối tài khoản Google thử, mở kết quả và đọc đủ ba tab. Trình duyệt từ chối quyền mở `localhost:5173`. Bôi đen trực tiếp, Picker và OAuth tương tác còn chờ kiểm chứng trình duyệt.
- Bản cục bộ dùng bộ nhớ cho phiên, tập tin riêng cho cấu hình và thao tác lưu. Mốc 3 bao gồm PostgreSQL, bộ đếm, worker đối soát bền vững, khôi phục thao tác, tài khoản đầy đủ, quy tắc trường, bản nháp, lịch sử và VI/EN.
- Ca chạy thật tập trung vào văn bản, kiểu chữ, danh sách, ô đơn giản và tab. Ảnh, header/footer, bố cục phân trang, quyền tài khoản thứ hai và thay đổi đồng thời trên Google chưa nằm trong ca thật này. Công cụ mô phỏng mới phủ các lỗi được liệt kê ở trên.

**Điểm duyệt**. Dừng ở mốc 2 theo đặc tả. Bản sao kết quả và bằng chứng API là căn cứ để xác nhận trước khi triển khai mốc 3.
