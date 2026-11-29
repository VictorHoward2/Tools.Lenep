# Xây dựng LENEP — Website cập nhật Google Docs theo mẫu

Hãy thiết kế, xây dựng, kiểm thử và bàn giao website có tên làm việc là **LENEP**. Website phục vụ người thường xuyên xử lý hợp đồng, biên bản, báo cáo và biểu mẫu có cấu trúc lặp lại trên Google Docs.

Người dùng chọn một Google Docs, bôi đen các thông tin biến đổi và đặt quy tắc cho chúng. Ở những lần sau, họ mở lại mẫu, nhập dữ liệu, xem trước từng thay đổi rồi lưu thành Google Docs mới hoặc cập nhật tài liệu hiện có.

Giao diện mặc định tiếng Việt, hỗ trợ đầy đủ tiếng Anh. Ngôn ngữ giao diện, ngôn ngữ đọc số và định dạng từng trường được cấu hình độc lập.

---

## 1. Tình huống chuẩn để thiết kế và nghiệm thu

Dùng một hợp đồng mẫu gồm nhiều tab (ví dụ: tab chính *Hợp đồng* và tab *Phụ lục*). Trong tab chính có: số hợp đồng (`125`), một chuỗi `125` khác không được đánh dấu, tên khách hàng xuất hiện ở hai vị trí, ngày ký, thời hạn, các khoản tiền thành phần, tổng tiền và tổng tiền bằng chữ.

Người dùng cần thực hiện được trong cùng một lần cập nhật:
- Đổi tên khách hàng một lần và thấy cả hai vị trí cập nhật đồng nhất.
- Tăng số hợp đồng từ `125` lên `126` (chuỗi `125` chưa đánh dấu phải giữ nguyên).
- Lấy ngày hết hạn bằng ngày ký cộng `12` tháng.
- Tính tổng tiền từ các khoản thành phần và tự động đọc tổng tiền thành chữ.
- Kiểm tra bảng trước/sau, lưu thành bản sao rồi mở kết quả trên Google Docs.
- Mở lại mẫu cho hợp đồng tiếp theo, dùng lại cấu hình và dữ liệu phù hợp.

Phần khung giữ nguyên nội dung, cấu trúc và thuộc tính định dạng ngoài phạm vi thay thế (văn bản mới dài/ngắn hơn có thể tự nhiên làm thay đổi xuống dòng, chiều cao bảng hoặc phân trang).

---

## 2. Tài khoản, quyền Google và danh sách tài liệu

- **Tài khoản & Liên kết:** Hỗ trợ đăng nhập Google, đăng ký/đăng nhập email + mật khẩu, khôi phục mật khẩu và đăng xuất. Tách phiên đăng nhập website khỏi kết nối Google Drive. Hiển thị rõ tài khoản website, tài khoản Google đang kết nối, trạng thái kết nối và thao tác ngắt/kết nối lại.
  - Chỉ liên kết tài khoản hệ thống với tài khoản Google khi người dùng chứng minh quyền kiểm soát cả hai phía. Dùng trường `sub` từ ID token Google đã xác thực làm định danh cố định của tài khoản Google; email trùng nhau chỉ là thông tin gợi ý, tuyệt đối không tự gộp.
- **Quyền Google & Dán URL:** Ưu tiên Google Picker kết hợp phạm vi tối thiểu `drive.file`. Không yêu cầu quyền đọc toàn bộ Drive và không yêu cầu bật công khai tệp.
  - Hỗ trợ dán URL Google Docs và thử mở bằng quyền hiện tại. Nếu ứng dụng chưa được cấp quyền theo tệp (`drive.file`), mở Google Picker để người dùng chọn đúng tệp đó rồi tiếp tục. Nếu chính tài khoản Google đang kết nối thiếu quyền đọc tệp, thông báo rõ và hướng dẫn đổi tài khoản hoặc xin quyền từ chủ tệp (hai tình huống này phải có thông báo và hướng xử lý khác nhau).
  - Khi mở tài liệu, kiểm tra riêng quyền đọc, sửa, sao chép và khả năng tạo tệp tại thư mục đích. Với tài liệu chỉ đọc nhưng được phép sao chép, hướng dẫn tạo bản sao có quyền sửa để làm mẫu. Giải thích rõ việc lưu cấu hình sẽ thêm dữ liệu neo vào Google Docs.
- **Vòng đời Token & Bảo mật:** Khi backend cần truy cập offline, mã hóa token OAuth khi lưu trữ tại backend, quản lý khóa tách biệt khỏi dữ liệu mã hóa và loại bỏ hoàn toàn token cùng nội dung hợp đồng khỏi log. Giữ nguyên `refresh_token` hợp lệ đang có nếu phản hồi cấp quyền mới thiếu trường này; tự làm mới `access_token` ở backend và hướng dẫn kết nối lại khi quyền bị thu hồi. Kiểm tra quyền sở hữu đối với từng tài nguyên LENEP tại backend.
- **Danh sách tài liệu:** Chỉ hiển thị các tài liệu đã thêm vào LENEP (tên hiển thị, tên Google Docs, lần dùng gần nhất, số trường, trạng thái cấu hình và trạng thái truy cập). Hỗ trợ tìm kiếm, sắp xếp, thêm tài liệu, mở lại, đổi tên hiển thị và gỡ khỏi danh sách (nêu rõ không xóa tệp trên Drive; nếu có tùy chọn dọn neo trên Docs, mô tả riêng và kiểm tra quyền trước khi chạy).

---

## 3. Đánh dấu tài liệu và quản lý trường

Luồng chính: **Chọn tài liệu → Đánh dấu → Chỉnh sửa → Xem trước → Lưu**.

- Khi mở lại tài liệu đã có cấu hình, cho chọn **“Dùng cấu hình đã lưu”** hoặc **“Đánh dấu lại”**. Giữ cấu hình đang dùng cho đến khi lưu thành công phiên bản thay thế. Tự động lưu nháp khi chuyển bước để không mất dữ liệu khi quay lại.
- **Phạm vi v1:** Chọn một tab để đánh dấu phần chi tiết trong một đoạn văn, một mục danh sách hoặc một ô bảng đơn giản (phần còn lại là phần khung; chưa triển khai đảo vùng đánh dấu phần khung). Chặn vùng rỗng, chồng lấn, lồng nhau, xuyên đoạn, xuyên ô hoặc chứa đối tượng chưa hỗ trợ. Nếu vùng chọn chỉ dính thêm ký tự kết thúc đoạn, tự cắt bỏ ký tự đó và hiển thị chính xác phần sẽ được đánh dấu. Bảo toàn các tab khác, hình ảnh, đầu trang, chân trang và bảng phức tạp khi xuất tài liệu.
- Khi bôi đen, cho chọn **“Tạo trường mới”** hoặc **“Dùng trường đã có”**. Mỗi trường (`Field`) có ID nội bộ cố định, mã nhãn duy nhất (VD: `int02`), tên gợi nhớ (VD: `Năm ký`), kiểu `int` / `float` / `string` / `date` và thuộc tính bắt buộc hoặc tùy chọn. Mỗi vị trí xuất hiện (`FieldOccurrence`) có ID riêng trỏ về `Field`. Giữ số điện thoại, CCCD và mã có số `0` đầu dưới dạng `string` trừ khi người dùng chủ động đổi kiểu.
- Hỗ trợ chỉnh phạm vi vùng, xóa vùng, ngắt liên kết một vị trí, hoàn tác/làm lại (Undo/Redo).
- **Trình chỉnh sửa (desktop):** Đặt tài liệu và bảng trường cạnh nhau. Bấm trường cuộn tới và làm nổi bật vị trí tương ứng (có nút chuyển từng vị trí nếu xuất hiện nhiều nơi); bấm vùng văn bản chọn đúng trường. Hiển thị giá trị cũ, nguồn giá trị, kết quả và lỗi tại trường. Hỗ trợ bàn phím; phân biệt vùng bằng màu kết hợp viền và nhãn. Không ghi mã nhãn vào nội dung tài liệu nguồn chỉ để hiển thị.

---

## 4. Ánh xạ Google Docs và bảo toàn định dạng

- Hiển thị cấu trúc Docs bằng giao diện có thể ánh xạ vùng chọn DOM về đúng `documentId`, `tabId`, `segmentId` và khoảng **UTF-16 đầu đóng, cuối mở** `[startIndex, endIndex)`. Giữ nguyên chuỗi nguồn khi tính tọa độ; tách chữ tài liệu khỏi chữ trên huy hiệu/nút giao diện. Xử lý chuẩn chọn ngược, tiếng Việt có dấu tổ hợp, emoji (surrogate pairs) và vùng đi qua nhiều `TextRun` trong cùng đoạn.
- **Neo vùng (`NamedRange`):** Dùng `NamedRange` theo từng `FieldOccurrence` với tên do ứng dụng quản lý. Khi mở lại hoặc sao chép, đọc lại tài liệu đích và xác minh neo bằng tên, tab, số vùng khớp (phải duy nhất 1 vùng liên tục, không bị tách mảnh), nội dung và ngữ cảnh lân cận. Nếu neo thiếu, trùng, bị tách hoặc mơ hồ, giữ bản nháp và hiển thị vị trí cần đánh dấu lại; chỉ nối lại khi xác định duy nhất vùng đúng.
- **Cập nhật có mục tiêu qua Docs API:** Không xuất ngược HTML để ghi đè tài liệu. Khi dùng nhiều lệnh xóa/chèn trên cùng bộ tọa độ, xử lý các vùng độc lập từ chỉ số lớn xuống nhỏ trong từng tab và phân đoạn. Nếu vùng có nhiều kiểu chữ, thông báo rõ văn bản thay thế dùng kiểu chữ của ký tự đầu tiên theo quy tắc v1. Áp dụng thuộc tính định dạng được phép ghi và kiểm tra/khôi phục neo sau cập nhật sao cho tài liệu vượt qua **hai lần cập nhật liên tiếp** ổn định (gồm cả vùng 1 ký tự và hai trường đứng sát nhau). Chặn trước khi lưu nếu định dạng/đối tượng trong vùng vượt phạm vi hỗ trợ.
- **Chuỗi đơn dòng ở v1:** Báo lỗi ngay khi nhập hoặc dán nội dung nhiều dòng và giữ nguyên nội dung để người dùng sửa; không tự chuyển `\n` sang ngắt dòng mềm `\v`.

---

## 5. Giá trị, công thức, ngày tháng và đọc số

Mỗi trường chỉ có một nguồn giá trị tại một thời điểm:
- `int`: nhập tay | tự tăng `+1` | tham chiếu trường số | công thức.
- `float`: nhập tay | tham chiếu trường số | công thức (mã nhãn là `float` nhưng tính toán dùng số thập phân chính xác cao Decimal với độ chính xác công bố, không dùng nhị phân IEEE-754).
- `string`: nhập tay | tham chiếu trường `string` | chuyển số thành chữ (`WORDS`). Hỗ trợ tiền tố và hậu tố hiển thị.
- `date`: chọn lịch | nhập ngày | `TODAY()` | tham chiếu trường ngày | `ADD_DAYS`, `ADD_MONTHS`, `ADD_YEARS`.

**Quy tắc trường tùy chọn (Optional):**
- Phân biệt rõ **“Giữ nội dung hiện tại”** và **“Xuất giá trị trống”**.
- **Giữ nội dung hiện tại:** **Không sinh lệnh ghi nào cho vị trí đó** (đảm bảo không bao giờ nhân đôi tiền tố/hậu tố qua nhiều lần lưu). Nếu các vị trí của cùng một trường đang có nội dung khác nhau, yêu cầu chọn một giá trị cụ thể trước khi trường khác tham chiếu tới nó.
- **Gán giá trị mới:** Luôn dựng chuỗi từ giá trị đầu vào/kết quả tính và áp dụng định dạng, tiền tố/hậu tố đúng một lần.
- **Xuất giá trị trống:** Bỏ cả tiền tố/hậu tố. Cho phép để trống trên bản sao mới; khi ghi vào tài liệu đang dùng làm mẫu, nếu thao tác làm mất khả năng điền lại (mất neo), cho chọn *Giữ nội dung hiện tại* hoặc *Lưu bản sao mới*. Nếu dùng bản xuất có vùng trống làm mẫu mới, chỉ rõ vùng cần đánh dấu lại.
- Trường số thiếu giá trị trong công thức bị coi là lỗi (không ngầm hiểu là `0`).

**Bộ máy công thức:**
- Hỗ trợ: `+`, `-`, `*`, `/`, `^`, dấu âm một ngôi, ngoặc `()`, `SQRT`, `QUOTIENT`, `MOD`, `ROUND`, `FLOOR`, `CEIL`, `ABS`.
- Cú pháp công thức độc lập với ngôn ngữ giao diện. Gợi ý theo mã/tên trường; lưu tham chiếu theo ID trường. Báo rõ đường dẫn phụ thuộc khi phát hiện vòng lặp.
- Quy ước toán học bắt buộc:
  - `2^3^2 = 512`, `-2^2 = -4`, `(-2)^2 = 4`.
  - `QUOTIENT(-7, 3) = -2`, `MOD(-7, 3) = -1` (cắt phần lẻ về phía `0`; `MOD(a, b) = a - QUOTIENT(a, b) * b`).
  - `ROUND(x, n)` mặc định `n = 0`, làm tròn đến giá trị gần nhất và **chọn hướng ra xa số 0 khi nằm đúng giữa** (tương đương `Decimal.ROUND_HALF_UP` / `decimal.js.ROUND_HALF_UP`): `ROUND(2.5, 0) = 3`, `ROUND(-2.5, 0) = -3`, `ROUND(-2.4, 0) = -2`.
  - Công thức dùng giá trị số trước định dạng; muốn cộng các khoản đã làm tròn thì dùng `ROUND` cho từng khoản. Tách bạch định dạng hiển thị Việt (`1.500.000,50`) và Anh (`1,500,000.50`) khỏi giá trị tính toán.
  - Chặn chia cho `0`, căn số âm, tham chiếu sai, vượt giới hạn và gán số thập phân vào `int` khi chưa có quy tắc chuyển đổi.
  - Phân tích bằng danh sách hàm/toán tử được phép; giới hạn độ dài, độ sâu, số mũ và độ chính xác; tuyệt đối không dùng `eval()` hay thực thi mã tùy ý.

**Đọc số (`WORDS`) & Ngày tháng (`date`):**
- `WORDS` hỗ trợ Việt/Anh, số âm, thập phân, viết hoa chữ đầu và tùy chọn `linh/lẻ`, `nghìn/ngàn`, `tư/bốn`. Tách riêng đọc số thường và đọc tiền tệ (`VND`/`USD`: đơn vị chính/lẻ, làm tròn, điều kiện dùng “chẵn”). Số tiền và tiền bằng chữ phải xuất phát từ cùng giá trị đã chốt.
- `date` lưu dạng `YYYY-MM-DD`. Chốt `TODAY()` theo múi giờ người dùng khi bắt đầu lần cập nhật. Cộng tháng/năm mà ngày đích không tồn tại thì lấy ngày cuối tháng đích.
- Cung cấp bộ chọn giao diện cho ngày, công thức và đọc số để người dùng thao tác không cần nhớ cú pháp.

---

## 6. Xem trước, lưu, đối chiếu toàn vẹn và xử lý xung đột

- **Backend là nguồn kết quả chuẩn** tạo bản xem trước có phiên bản (`UpdateRun`), chốt: tài liệu cơ sở, dấu vân tay toàn vẹn chuẩn hóa, phiên bản mẫu/bộ quy tắc, dữ liệu đầu vào, kết quả từng trường, chuỗi hiển thị từng vị trí, ngày `TODAY()` và mốc tự tăng. Thay đổi đầu vào tạo bản xem trước mới. Nêu rõ bản xem trước thể hiện nội dung; phân trang thực tế do Google Docs quyết định.
- Khi nhấn **Lưu**, mặc định **“Lưu thành tài liệu mới”** (cho đặt tên và chọn thư mục được phép). Với **“Lưu vào tài liệu hiện có”**, hiển thị rõ tài liệu đích để xác nhận.
  - **Nhánh ghi vào tài liệu hiện có:** Dùng `writeControl.requiredRevisionId` gắn với phiên bản đã xem trước. Nếu xung đột, giữ đầu vào, đọc lại tài liệu, đối chiếu vùng và yêu cầu duyệt bản xem trước mới.
  - **Nhánh lưu thành bản sao mới:**
    1. Kiểm tra phiên bản nguồn ngay trước khi gọi `files.copy` để chặn sớm nếu nguồn vừa thay đổi.
    2. Sau khi sao chép, đọc lại bản sao (`includeTabsContent=true`) và đối chiếu **dấu vân tay chuẩn hóa theo ngữ nghĩa** (so nội dung, neo, kiểu chữ, loại/cấp/thứ tự danh sách, bảng biểu... hoạt động ổn định dù Google giữ hay đổi các ID nội bộ như `listId`, `inlineObjectId`, `namedRangeId`) trên **toàn bộ các tab và phân đoạn đọc được của tài liệu** (bao gồm cả tab phụ như *Phụ lục* nằm trong tệp xuất ra). Nếu có phần nào ngoài khả năng kiểm tra, hiển thị rõ giới hạn đó trên giao diện xem trước.
    3. Nếu phát hiện nguồn đã đổi trong lúc sao chép: dừng cập nhật và yêu cầu xem lại bản mới. **Quy tắc dọn bản sao dang dở:** Chỉ tự đưa bản sao vào thùng rác khi thỏa mãn đồng thời mọi điều kiện — xác nhận đúng tệp do thao tác này tạo (qua `appProperties`), tệp chưa bàn giao cho người dùng, chưa phát sinh chỉnh sửa tiếp theo sau bản sao gốc, chính sách dọn đã công bố và tài khoản có quyền `capabilities.canTrash = true`. Nếu thiếu bất kỳ điều kiện nào, giữ nguyên tệp và hiển thị liên kết để người dùng tự chọn giữ hoặc xóa.
    4. Khi ghi lên bản sao hợp lệ, dùng `requiredRevisionId` của chính bản sao đó.
- **Idempotency & Đối soát khi mất phản hồi:**
  - Mỗi ý định lưu có một `operationKey` bền vững gắn với người dùng, bản xem trước và đích lưu; backend ghi nhận thao tác vào DB *trước* khi gọi Google. Cùng mã + cùng dữ liệu trả về cùng trạng thái/kết quả; cùng mã + khác dữ liệu phải bị từ chối.
  - Gắn `operationKey` vào `appProperties` ngay trong yêu cầu `files.copy`. Khi mất phản hồi, tìm lại bằng `appProperties` (có kiểm tra `incompleteSearch` và `trashed = false`):
    - Tìm thấy đúng 1 bản sao khớp → tiếp tục trên tệp đó.
    - Chưa thấy (0 tệp) hoặc `incompleteSearch = true` → **không vội kết luận thất bại hay sao chép lại**; hiển thị trạng thái **“Đang xác minh kết quả”** và đối soát lại với khoảng chờ tăng dần (exponential backoff).
    - Tìm thấy nhiều kết quả khớp hoặc hết hạn mức đối soát tự động → chuyển sang trạng thái **cần xử lý thủ công** (áp dụng nguyên tắc đối soát tương tự khi Docs đã ghi nhưng backend chưa kịp lưu trạng thái thành công).
- **Quy tắc số tự tăng (Tách lease tiến trình và quyền giữ số):**
  - Xem trước nhiều lần trong cùng một lần cập nhật luôn cho cùng một số dự kiến.
  - Trước khi ghi ra Google, kiểm tra phiên bản mốc và dành quyền sử dụng số bằng cơ chế bền vững (2 phiên cùng dự kiến số `126` chỉ 1 phiên đi tiếp với `126`; phiên kia tạo bản xem trước số mới). Chỉ chốt mốc đúng 1 lần sau khi xác nhận thành công.
  - **Tách bạch hai cơ chế khóa:**
    - *Thời hạn xử lý của tiến trình (`processingLease`):* Khi tiến trình A mất kết nối và hết hạn, tiến trình B được tiếp quản **cùng thao tác đó** để đối soát tiếp (phục hồi được sau khi khởi động lại backend).
    - *Quyền giữ số (`numberReservation`):* Hết hạn tiến trình **không tự giải phóng số `126` cho hợp đồng khác**. Nếu rơi vào xử lý thủ công sau khi hết đối soát tự động, v1 cung cấp 2 thao tác rõ ràng: **(1) Xác nhận hoàn tất/dùng tiếp tệp đã tìm thấy** (chốt số `126`), hoặc **(2) Hủy thao tác và đánh dấu bỏ số `126` (void)** để cấp `127` cho lần tiếp theo, kèm cảnh báo rõ và lưu vết số bỏ trong lịch sử.
- Sau khi lưu thành công: hiển thị tên, liên kết Google Docs kết quả, hình thức lưu, thời điểm và mốc số mới; cho phép chủ động chọn **“Dùng kết quả làm nguồn cho lần tiếp theo”**.

---

## 7. Bản nháp, lịch sử và kiến trúc

- Phân biệt rõ trên giao diện: **“Đã lưu nháp”**, **“Đã lưu cấu hình”** và **“Đã ghi Google Docs”**.
- Lịch sử hiển thị các lần cập nhật (gồm cả số bị đánh dấu bỏ nếu có), liên kết tệp kết quả và nút **“Tạo lần cập nhật mới từ dữ liệu lần này”**: chỉ nạp lại đầu vào thủ công còn tương thích với phiên bản mẫu hiện tại (báo rõ trường đã đổi kiểu hoặc bị xóa); tính lại công thức, `TODAY()` và số tự tăng cho lần mới.
- Mô hình dữ liệu tối thiểu: `User`, `GoogleConnection`, `DocumentReference`, `Template`, `TemplateVersion`, `Field`, `FieldOccurrence`, `UpdateRun`, `SaveOperation`, `OutputDocument` (tách cấu hình có phiên bản khỏi trạng thái bộ đếm/số giữ chỗ và trạng thái thao tác lưu).
- **Linh hoạt công nghệ:** Nếu có dự án sẵn (VD: Vue + FastAPI), ưu tiên stack và quy ước hiện có với backend làm nguồn kết quả chuẩn cho preview và save (frontend chỉ kiểm tra đầu vào tức thời). Nếu khởi tạo dự án mới bằng TypeScript full-stack, có thể chia sẻ thư viện tính toán nhưng backend vẫn giữ quyền chốt cuối cùng. Ghi phiên bản bộ quy tắc và dùng chung một bộ ví dụ nghiệm thu.

---

## 8. Thực hiện theo mốc và bàn giao

- **Mốc 1 — Thiết kế ngắn gọn:** Trình bày màn hình, schema, API, chiến lược neo UTF-16, quy tắc trường rỗng, cơ chế dấu vân tay ngữ nghĩa toàn tài liệu, tách biệt `processingLease` / `numberReservation` và các điểm mất phản hồi khi lưu. Liệt kê giả định cần thử trên Google thật. *(Chỉ dừng xin xác nhận nếu còn quyết định mở về tech stack, quyền Google hoặc chính sách nghiệp vụ).*
- **Mốc 2 — Chứng minh phần khó nhất trên Google Docs thật (Cổng duyệt mặc định):** Dùng tệp Docs thật có 2 chuỗi `125` giống nhau (chỉ đánh dấu 1 chuỗi), emoji, dấu tổ hợp tiếng Việt, vùng giáp ranh chữ đậm/thường, danh sách, ô bảng đơn giản, trường 1 ký tự và 2 trường đứng sát nhau. Thực hiện: *Chọn vùng → lưu cấu hình → mở lại → thay ngắn thành dài → lưu bản sao → mở lại bản sao và cập nhật lần thứ hai*. Xuất bằng chứng kiểm chứng bằng API và tệp kết quả mở kiểm tra được trên Docs (chứng minh chuỗi `125` không đánh dấu, kiểu chữ, neo và phần khung còn nguyên). **Dừng báo cáo và chờ xác nhận tại mốc này** (nếu thiếu thông tin OAuth thật thì ghi rõ “chưa kiểm chứng trên Docs thật” trước khi làm tiếp phần độc lập).
- **Mốc 3 — Hoàn thiện & Bàn giao:** Hoàn thiện 4 kiểu trường, công thức, song ngữ VI/EN, hai hình thức lưu, đối soát lỗi, bản nháp, lịch sử và xử lý lỗi.

**Bộ nghiệm thu tối thiểu bắt buộc (12 kịch bản):**
1. Hai tài khoản độc lập (dùng `sub`, không tự gộp chỉ vì trùng email), quyền đọc/sửa/sao chép khác nhau, phân biệt lỗi dán URL (chưa cấp quyền `drive.file` vs tài khoản thiếu quyền đọc), giả lập `access_token` hết hạn, phản hồi thiếu `refresh_token` mới và kết nối bị thu hồi.
2. Hai lần cập nhật liên tiếp đúng vị trí và kiểu chữ trên cùng tài liệu, gồm trường 1 ký tự, emoji, dấu tổ hợp, 2 trường đứng sát nhau và trường nhiều vị trí.
3. Trường tùy chọn: *Giữ nội dung hiện tại* (không sinh lệnh ghi, không nhân đôi tiền tố/hậu tố), *Xuất giá trị trống* (trên bản sao và chặn làm hỏng neo trên mẫu), báo lỗi dán nhiều dòng và báo lỗi công thức tham chiếu trường thiếu giá trị.
4. Công thức: `2^3^2 = 512`, `-2^2 = -4`, `(-2)^2 = 4`, `QUOTIENT(-7, 3) = -2`, `MOD(-7, 3) = -1`, `ROUND(2.5, 0) = 3`, `ROUND(-2.5, 0) = -3`, `ROUND(-2.4, 0) = -2`, `0.1 + 0.2 = 0.3`, phát hiện đường dẫn vòng lặp và tổng các khoản đã `ROUND`.
5. Đọc số Việt/Anh theo cấu hình; tiếng Việt kiểm tra tối thiểu `0`, `15`, `21`, `24`, `25`, `105`, `2026` (*“hai nghìn không trăm hai mươi sáu”* với cấu hình nghìn/linh), `1.000.005`, `1.000.000.000`, số âm, thập phân và tiền tệ (`VND`/`USD`).
6. Ngày cuối tháng (`31/01 + 1 tháng`), năm nhuận và xem trước trước nửa đêm rồi lưu sau nửa đêm.
7. Nguồn bị sửa sau khi xem trước ở nhánh ghi đè (`requiredRevisionId`) và nhánh tạo bản sao (gồm thay đổi trong tab chính như đổi loại danh sách).
8. **Bài kiểm tra tab Phụ lục bị sửa giữa lúc xem trước và lúc tạo bản sao:** Chỉ rõ người dùng thấy gì, quá trình ghi bị chặn thế nào và tệp bản sao dang dở nào được dọn (đủ điều kiện `canTrash`) hay được giữ lại kèm liên kết trên Drive.
9. **Bài kiểm tra mất phản hồi sau khi Google đã tạo bản sao cho hợp đồng số 126:** Chỉ rõ người dùng thấy trạng thái đối soát nào, xử lý `incompleteSearch`/backoff ra sao, khởi động lại backend giữa chừng thì tiến trình mới tiếp quản thế nào, số 126 được chốt hay đánh dấu bỏ (void) ra sao và tệp nào còn trên Drive.
10. Nhấn Lưu 2 lần (idempotency), 2 phiên tranh cùng số `126`, và mất phản hồi sau khi ghi Docs.
11. Dùng lại dữ liệu từ lịch sử sau khi một trường đã đổi kiểu hoặc bị xóa.
12. Phần khung, chuỗi `125` chưa đánh dấu và nội dung ngoài phạm vi đánh dấu v1 (tab khác, header, footer, ảnh, bảng phức tạp) được bảo toàn nguyên vẹn.

**Hồ sơ bàn giao:** Mã nguồn, database migration, `.env.example`, hướng dẫn cấu hình Google Cloud (OAuth, Picker, Docs/Drive API), lệnh chạy/kiểm thử và báo cáo nghiệm thu (tách riêng phần đã chạy với Google Docs thật, phần mô phỏng lỗi và giới hạn còn lại của v1).