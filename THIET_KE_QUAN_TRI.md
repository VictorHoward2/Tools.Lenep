# Thiết kế trang quản trị LENEP

LENEP hiện có **Gói của tôi** và lịch sử cho khách hàng. Người vận hành dùng lệnh `billing:admin` để tra đơn, cấp Premium có thời hạn, ghi nhận hoàn tiền và xem trạng thái lô. Giao diện web hiện chưa có trang quản trị, tài khoản quản trị hoặc API quản trị. [Lệnh vận hành hiện có](scripts/billing-admin.ts) · [Kế hoạch mở bán](KE_HOACH_THUONG_MAI.md)

Đề xuất tạo khu quản trị tại **`/admin`**, dùng cùng phiên đăng nhập LENEP và quyền quản trị lưu trong PostgreSQL. Trang mở đầu ưu tiên các giao dịch và lô cần người xử lý. Chọn một dòng mở bảng chi tiết ở bên phải trên máy tính, hoặc một trang chi tiết riêng trên điện thoại. Các con số trong khung dưới là dữ liệu minh họa.

## 1. Bố cục và điều hướng

~~~text
LENEP · Quản trị                   [Tìm mã đơn, email, mã lô]    [Tài khoản]
─────────────────────────────────────────────────────────────────────────────
Tổng quan          Tổng quan                                  [7 ngày qua]
Đơn hàng
Tài khoản          12 đơn đã trả tiền   3 đơn cần đối soát    2 lô tạm dừng
Lô tài liệu
Nhật ký            Cần xử lý
                   ┌──────────┬─────────────────────┬────────┬───────────┐
                   │ Mã       │ Vấn đề              │ Tuổi   │ Thao tác  │
                   ├──────────┼─────────────────────┼────────┼───────────┤
                   │ #100126  │ Lệch số tiền        │ 18 phút│ Xem đơn   │
                   │ #100127  │ Chờ xác minh        │ 9 phút │ Xem đơn   │
                   │ Lô …3f2a │ Cần kết nối lại Drive│ 5 phút│ Xem lô    │
                   └──────────┴─────────────────────┴────────┴───────────┘
~~~

| Mục | Nội dung cần thấy | Thao tác |
| --- | --- | --- |
| **Tổng quan** | Số đơn trả tiền trong khoảng chọn, số đơn cần đối soát hiện tại, số lô tạm dừng, tác vụ lâu nhất đang chờ. Bảng ưu tiên mục còn cần xử lý, có tuổi và lý do. | Chọn thẻ hoặc một dòng để mở đúng danh sách đã lọc. |
| **Đơn hàng** | Mã đơn, email che một phần, giá đã chốt, kỳ hạn, hạn mức, trạng thái, thời điểm mua và thời điểm kiểm tra. Lọc theo trạng thái, khoảng ngày hoặc mã đơn. | Xem chi tiết, kiểm tra lại payOS, xác nhận đơn đủ điều kiện, ghi nhận đã hoàn tiền. |
| **Tài khoản** | Tìm theo email hoặc ID. Chi tiết gồm gói hiện tại, kỳ tiếp theo, hạn mức, lượt đã dùng và đang giữ, ngày hết hạn và lịch sử cấp hoặc thu hồi. | Cấp kỳ Premium thử, thu hồi kỳ cấp thủ công, mở đơn hoặc lô liên quan. |
| **Lô tài liệu** | Tìm theo mã lô hoặc mã thao tác. Hiện thời gian chờ, số dòng theo trạng thái, lý do tạm dừng và trạng thái giữ lượt. | Xem chi tiết theo dòng, sao chép mã hỗ trợ và hướng dẫn khách tiếp tục từ lịch sử của họ. |
| **Nhật ký** | Người thao tác, hành động, đối tượng, thời điểm, lý do và trạng thái trước/sau. Lọc theo người thực hiện hoặc mã đối tượng. | Mở các đơn, tài khoản và lô liên quan để rà soát. |

Trên máy tính, thanh điều hướng bên trái và bộ lọc giữ vị trí khi người vận hành đọc bảng. Bảng có phân trang, trạng thái tải, dữ liệu trống và lỗi. Trên điện thoại, mỗi hàng hiện mã, trạng thái, tuổi và nút mở chi tiết. Thông báo dùng chữ cùng màu để phân biệt trạng thái. Các bộ lọc được giữ khi quay lại từ chi tiết.

## 2. Ba luồng nghiệp vụ cần có

### Đối soát đơn thanh toán

1. Mở **Đơn hàng → Cần đối soát** rồi chọn đơn. Chi tiết hiển thị giá và kỳ hạn đã chốt, số tiền payOS xác nhận, mã giao dịch, thời điểm đối chiếu và lý do đang treo.
2. Chọn **Kiểm tra lại payOS**. Nếu đối chiếu đủ tiền, đúng mã và trạng thái thanh toán hợp lệ, người có quyền tài chính có thể chọn **Xác nhận và cấp kỳ Premium** cho ca cần duyệt thủ công. Giao diện cho xem tài khoản nhận, kỳ và hạn mức sẽ được cấp, rồi yêu cầu lý do.
3. Nếu số tiền sai hoặc thông tin đích chưa khớp, giữ **Cần đối soát** và hiện lý do. Người vận hành ghi chú để chuyển giao ca.
4. Khi đã hoàn tiền tại cổng hoặc ngân hàng, chọn **Ghi nhận đã hoàn tiền**. Nhập mã tham chiếu và lý do. Hộp xác nhận cho thấy kỳ Premium sẽ bị thu hồi, các kỳ còn lại và tài khoản bị ảnh hưởng. Sau khi lưu, trạng thái đơn và nhật ký cùng cập nhật. Thao tác này ghi nhận giao dịch hoàn tiền đã thực hiện bên ngoài hệ thống.

Ví dụ, đơn **#100126** có giá **100.000 ₫** và payOS báo **80.000 ₫**. Nút cấp kỳ bị khóa với lý do số tiền không khớp. Nếu quản trị viên mở lại đơn đã được xác minh và cấp quyền, giao diện hiện kỳ đã cấp để tra cứu. Gửi lại hành động không cấp thêm một kỳ.

### Cấp và rà soát quyền Premium

1. Tìm đúng tài khoản theo email hoặc ID. Trang chi tiết cho thấy kỳ đang chạy, kỳ đã đặt trước và số lượt theo từng kỳ.
2. Chọn **Cấp kỳ thử**, nhập số ngày, hạn mức và lý do. Xem trước ngày bắt đầu và kết thúc theo cơ chế cấp kỳ hiện tại. Nếu tài khoản đã có quyền, kỳ mới nối tiếp kỳ đã cấp.
3. Xác nhận. Kỳ hiển thị nguồn **Cấp thủ công** và người cấp. Nếu cấp nhầm, người có quyền có thể thu hồi đúng kỳ thủ công, với lý do được lưu trong nhật ký.
4. Đối chiếu lượt đã dùng, đang giữ và còn lại. Nếu lượt đang giữ do một lô chưa xác minh, mở lô để xem nguyên nhân và trạng thái thao tác.

Ví dụ, khách được cấp thử **7 ngày và 20 lượt xuất**. Một lô giữ 5 lượt thì chi tiết hiển thị **0 đã dùng, 5 đang giữ, 15 còn lại**. Khi 4 dòng hoàn tất và dòng còn lại được xác nhận chưa tạo tệp, kết quả là **4 đã dùng, 0 đang giữ, 16 còn lại**.

### Hỗ trợ lô tài liệu

1. Khách cung cấp mã lô hoặc mã thao tác. Nhân viên mở **Lô tài liệu**, kiểm tra số dòng, số đã hoàn tất, số đang xác minh và nguyên nhân tạm dừng.
2. Nếu lỗi quyền Drive, gửi khách hướng dẫn kết nối lại từ **Tài khoản** rồi tiếp tục lô tại **Lịch sử cập nhật**. Nếu tác vụ còn đang đối soát, dùng mã thao tác hiện tại để theo dõi.
3. Nếu khách cần cung cấp thêm thông tin, ghi chú hỗ trợ theo mã lô và trạng thái. Màn hình chỉ lấy dữ liệu vận hành cần thiết như mã, mốc thời gian, trạng thái và mã lỗi. Quyền mở Google Docs kết quả thuộc về tài khoản Google có quyền với tệp.

## 3. Phân quyền và nhật ký

Đề xuất tách ba vai trò để một người có thể vận hành lúc đầu và bổ sung nhân sự sau này.

| Vai trò | Xem | Thay đổi |
| --- | --- | --- |
| **Chủ hệ thống** | Toàn bộ phần quản trị theo giới hạn dữ liệu của trang | Quản lý vai trò, cấp hoặc thu hồi kỳ thủ công, xử lý đơn và điều khiển nhận đơn khi có chức năng này |
| **Tài chính** | Đơn hàng, tài khoản liên quan, lịch sử quyền và nhật ký tài chính | Đối soát, xác nhận đơn hợp lệ, ghi nhận đã hoàn tiền |
| **Hỗ trợ** | Trạng thái gói, đơn, lô và lỗi để hướng dẫn khách, với thông tin khách được che trong danh sách | Ghi chú hỗ trợ; quyền cấp kỳ thử có thể giao riêng nếu cần |

- Gán chủ hệ thống đầu tiên bằng quy trình vận hành theo ID LENEP, có ghi nhật ký. Server kiểm tra quyền với mọi đường dẫn và API quản trị. Giao diện chỉ hiển thị nút phù hợp với quyền. Kiểm tra lại phiên gần thời điểm thực hiện thao tác nhạy cảm như cấp quyền, hoàn tiền hoặc thay đổi vai trò.
- Dùng cơ chế giao dịch hiện có cho xác minh đơn và cấp kỳ. Bước xác nhận kiểm tra trạng thái mới nhất sau khi người vận hành mở trang. Ghi người thực hiện từ phiên đăng nhập, đối tượng, giá trị trước/sau, lý do, thời điểm và mã tham chiếu. Nhật ký phục vụ truy vết; tài khoản quản trị thông thường không có thao tác sửa hoặc xóa nhật ký.
- API quản trị dùng dữ liệu tóm tắt riêng. Bảng chi tiết lô giới hạn ở trạng thái và mã lỗi, vì nháp lô có thể chứa nội dung nhập từ CSV, Sheets hoặc tài liệu. Token Google, khóa payOS, nội dung nháp và ô bảng nguồn nằm ngoài thông tin hiển thị trong admin.
- Lệnh terminal tiếp tục phục vụ khi giao diện gặp sự cố. Đồng bộ mã hành động và cách lưu nhật ký giữa CLI và web để tra cứu trong cùng một nơi.

## 4. Trình tự triển khai

| Mốc | Phần làm | Điều kiện đạt |
| --- | --- | --- |
| **1. Trang đọc và tra cứu** | Xây `/admin`, gán quyền, trang Tổng quan, danh sách Đơn hàng, Tài khoản, Lô và Nhật ký. | Tài khoản được giao quyền thấy đúng dữ liệu. Tài khoản thường gọi trực tiếp API quản trị bị từ chối. |
| **2. Xử lý nghiệp vụ** | Nối kiểm tra payOS, xác nhận đơn, ghi nhận hoàn tiền, cấp kỳ thử và thu hồi kỳ thủ công với xác nhận và nhật ký. | Hai lần xác nhận cùng đơn tạo đúng một kỳ. Các thao tác có lý do và người thực hiện trong nhật ký. |
| **3. Điều hành bán hàng** | Thêm công tắc nhận đơn có ghi nhật ký. Xem cấu hình giá, kỳ hạn và hạn mức; sau đó bổ sung sửa bảng giá có hiệu lực theo thời điểm nếu vận hành cần. | Khi dừng nhận đơn, đơn đã tạo vẫn được đối soát. Giá và điều khoản đã lưu của đơn cũ vẫn tra cứu được khi giá mới có hiệu lực. |

## 5. Nghiệm thu từng bước

1. Đăng nhập lần lượt bằng tài khoản khách, hỗ trợ và chủ hệ thống. Thử mở `/admin` và gọi trực tiếp API. Khách bị từ chối. Hỗ trợ có thể tra lô và bị từ chối nếu gọi hành động ghi nhận hoàn tiền.
2. Dùng dữ liệu giả tạo một đơn đúng tiền và một đơn lệch tiền. Mở cùng một đơn hợp lệ ở hai phiên quản trị và xác nhận. Cần có đúng một kỳ Premium. Đơn lỗi còn hiển thị lý do cần đối soát.
3. Cấp kỳ thử 7 ngày với 20 lượt, kiểm tra trang **Gói của tôi** bằng tài khoản khách, rồi thu hồi kỳ thử. Cần thấy đúng ngày, nguồn cấp và lịch sử thu hồi. Kiểm tra thêm ca ghi nhận hoàn tiền đã thực hiện, bảo đảm chỉ kỳ gắn với đơn đó bị ảnh hưởng.
4. Mô phỏng lỗi Drive và một lần lưu mất phản hồi. Chi tiết lô cần cho biết dòng nào tạm dừng, dòng nào đang xác minh, với mã đủ để khách tìm đúng thao tác trong lịch sử. Dữ liệu đầu vào và token nằm ngoài API quản trị.
5. Thử từ máy tính và điện thoại. Bộ lọc, mở chi tiết, hủy xác nhận và đọc thông báo lỗi đều phải dùng được trước khi chuyển sang giai đoạn triển khai công khai.

Thiết kế dùng trạng thái và dữ liệu đã có từ hệ thống bán gói, quyền Premium và hàng đợi. Phân quyền web, giao diện, API và các ca kiểm thử vận hành là công việc của giai đoạn triển khai. [Dữ liệu bán gói](db/003_commerce.sql) · [Dữ liệu lô](db/002_batches.sql) · [Nghiệm thu bán gói](HUONG_DAN_NGHIEM_THU.md#7-nghiệm-thu-bán-gói-premium)
