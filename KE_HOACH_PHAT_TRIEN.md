# Kế hoạch phát triển LENEP v1

LENEP giúp người dùng đánh dấu các vị trí cần điền trong Google Docs, định nghĩa quy tắc cho từng trường và dùng lại mẫu cho các lần cập nhật sau. Ca nghiệm thu xuyên suốt là hợp đồng nhiều tab, trong đó một vị trí `125` tăng thành `126`, vị trí `125` còn lại giữ nguyên, tên khách hàng đổi ở hai chỗ, ngày hết hạn và tiền bằng chữ được tính tự động, rồi người dùng mở được bản sao trên Google Docs.

Đặc tả sản phẩm nằm trong [`_/yeucau.md`](_/yeucau.md). Mốc 3 đã có mã nguồn, migration và luồng kiểm chứng v1 với Google Docs thật. Xem [báo cáo nghiệm thu](BAO_CAO_NGHIEM_THU.md) và [hướng dẫn tự xác nhận](HUONG_DAN_NGHIEM_THU.md) để kiểm tra phần còn chờ trên trình duyệt.

## Mốc thực hiện

| Mốc | Hạng mục | Điều kiện hoàn tất |
| --- | --- | --- |
| 1. Thiết kế | Chốt luồng màn hình, mô hình dữ liệu, API, quyền Google, chiến lược neo, đối chiếu bản sao và phục hồi thao tác lưu. | Có thiết kế dưới đây và danh sách giả định cần kiểm chứng ở mốc 2. |
| 2. Kiểm chứng trên Google Docs thật | Dựng luồng mỏng từ chọn tài liệu tới lưu cấu hình, mở lại, thay ngắn thành dài, lưu bản sao và cập nhật bản sao lần hai. Ưu tiên kiểm chứng ánh xạ vùng chọn và tính toàn vẹn. | Có bằng chứng trước/sau từ API, kết quả có thể mở trên Google Docs và danh sách giới hạn đã quan sát. Báo cáo rồi dừng chờ xác nhận trước mốc 3. |
| 3. Hoàn thiện và bàn giao | Hoàn thiện đăng nhập, thư viện tài liệu, trình sửa mẫu, bộ quy tắc, lưu có đối soát, bản nháp, lịch sử, VI/EN và hồ sơ vận hành. | Đạt bộ nghiệm thu bên dưới. Báo cáo ghi rõ ca chạy thật, ca mô phỏng và giới hạn v1. |

### Stack đề xuất

Dùng TypeScript xuyên suốt, React + Vite cho giao diện, Fastify cho API và PostgreSQL cho dữ liệu. Chạy giao diện và API cùng origin ở môi trường triển khai. API và worker dùng chung mã nghiệp vụ và PostgreSQL. Worker tiếp quản các thao tác lưu và đối soát bền vững từ cơ sở dữ liệu sau khi khởi động lại. Thư viện `decimal.js` phục vụ tính số. Backend chịu trách nhiệm chốt kết quả xem trước và kế hoạch ghi.

## Màn hình và luồng người dùng

| Màn hình | Luồng chính |
| --- | --- |
| Đăng nhập và cài đặt | Đăng nhập Google hoặc email/mật khẩu, đăng ký, khôi phục và đăng xuất. Cài đặt hiển thị tài khoản LENEP, tài khoản Drive, trạng thái kết nối và thao tác ngắt hoặc kết nối lại. VI là mặc định, EN phủ toàn bộ luồng. Ngôn ngữ giao diện, ngôn ngữ đọc số, định dạng trường và múi giờ có cấu hình riêng. |
| Thư viện tài liệu | Hiển thị tài liệu đã thêm, tên hiển thị và tên Docs, lần dùng gần nhất, số trường, trạng thái cấu hình và quyền truy cập. Tìm kiếm, sắp xếp, đổi tên và gỡ khỏi danh sách LENEP. Tài liệu trên Drive vẫn được giữ khi gỡ. |
| Chọn và đánh dấu | Picker hoặc dán URL. Nếu đã có mẫu, chọn dùng cấu hình đã lưu hoặc đánh dấu lại. Desktop đặt Docs cạnh bảng trường. Chọn vùng để tạo/dùng lại trường, chỉnh biên, xóa hoặc ngắt liên kết, Undo/Redo. Bấm trường hay vùng để điều hướng hai chiều, có phím tắt, nhãn và viền. |
| Chỉnh sửa và xem trước | Hiện giá trị cũ, nguồn, kết quả và lỗi theo trường, điều hướng qua các vị trí lặp. Có bộ chọn lịch, trình tạo công thức và đọc số. Bảng trước/sau theo từng vị trí, nêu giới hạn kiểm tra và phân trang. Tự lưu nháp khi chuyển bước. |
| Lưu và lịch sử | Mặc định tạo bản sao, cho chọn tên và thư mục. Nhánh ghi vào tài liệu hiện có yêu cầu xác nhận đích. Hiển thị riêng trạng thái nháp, cấu hình và lần ghi Docs. Lưu thành công hiện tên, liên kết, chế độ lưu, thời điểm, mốc tự tăng và nút dùng kết quả làm nguồn. Lịch sử hỗ trợ chạy lại từ dữ liệu và hiện số đã bỏ. |

## Dữ liệu và hợp đồng API dự kiến

| Dữ liệu | Vai trò và ràng buộc |
| --- | --- |
| `User`, `GoogleIdentity`, `GoogleConnection` | Người dùng, danh tính đăng nhập Google duy nhất theo `issuer + sub`, và phiên cấp quyền Drive riêng. Kết nối gắn với người dùng, Google `sub`, phạm vi, trạng thái và token mã hóa, với khóa ở cấu hình bí mật bên ngoài DB. Liên kết tài khoản cần bằng chứng kiểm soát cả hai phía. |
| `DocumentReference`, `Template`, `TemplateVersion` | Tham chiếu Docs do người dùng thêm, mẫu và phiên bản cấu hình bất biến. Nháp đánh dấu lại giữ riêng. Chỉ chuyển phiên bản hiện hành sau khi ghi và xác minh neo thành công. |
| `Field`, `FieldOccurrence` | ID logic của trường ổn định giữa các phiên bản, mã nhãn duy nhất trong phiên bản. Mỗi vị trí có ID và tên neo riêng, luôn trỏ về trường. Lưu tab, phân đoạn, nội dung/ngữ cảnh cần đối chiếu và thông tin phạm vi đọc được. Chỉ số chỉ có hiệu lực cho snapshot tương ứng. |
| `UpdateDraft`, `UpdateRun` | Nháp chỉnh sửa có thể tiếp tục. Bản xem trước do backend tạo và bất biến, gắn snapshot cơ sở và đích đã duyệt nếu có, phiên bản mẫu, dấu vân tay có phiên bản chuẩn hóa, dữ liệu đầu vào, kết quả và chuỗi ở từng vị trí, ngày theo múi giờ và mốc tự tăng. |
| `NumberCounter`, `NumberReservation` | Mốc theo mẫu và ID trường ổn định, tách khỏi cấu hình. Mỗi số chỉ có một quyền giữ theo bộ đếm. Ghi lại trạng thái đã giữ, đã chốt hoặc đã bỏ cùng thao tác liên quan. |
| `SaveOperation`, `OutputDocument` | Khóa duy nhất `userId + operationKey`, dữ liệu ý định lưu, trạng thái từng bước, hạn và phiên bản nhận lease, lần đối soát tiếp theo, dấu vết bằng chứng và tệp kết quả. Chốt kết quả và mốc số trong cùng giao dịch DB. |

| API dự kiến | Trách nhiệm |
| --- | --- |
| `/auth/*`, `/google/connections/*` | Phiên LENEP, liên kết danh tính, OAuth callback, trạng thái Drive và cấp access token ngắn hạn cho Picker khi cần. |
| `/documents`, `POST /documents/resolve`, `GET /documents/:id/snapshot` | Quản lý thư viện, mở URL/đối chiếu lựa chọn Picker, đọc snapshot có tab và trạng thái từng quyền. |
| `/templates/:id/draft`, `POST /templates/:id/versions` | Lưu nháp đánh dấu và ghi neo theo revision trước khi công bố phiên bản. Một lần lưu cấu hình mất phản hồi cần đọc lại tập neo trước khi thử tiếp. |
| `/update-drafts/:id`, `POST /update-drafts/:id/previews` | Lưu nháp và tạo `UpdateRun` mới khi thay đổi đầu vào hay đích yêu cầu xem trước. |
| `POST /previews/:id/save`, `GET /save-operations/:id`, `POST /save-operations/:id/resolve` | Tiếp nhận ý định, đọc trạng thái và xử lý thủ công có xác thực người sở hữu. Cùng khóa và cùng dữ liệu trả về cùng thao tác, khác dữ liệu bị từ chối. |
| `GET /templates/:id/history`, `POST /history/:id/reuse` | Liệt kê kết quả và nạp lại đầu vào thủ công còn tương thích. Báo trường đã xóa/đổi kiểu, tính lại công thức, `TODAY()` và mốc tự tăng ở lần mới. |

### Google OAuth và quyền tài liệu

- Tách đăng nhập LENEP khỏi cấp quyền Drive. Backend xác thực ID token, dùng `sub` làm định danh và yêu cầu xác minh lại khi liên kết tài khoản hiện có. Email chỉ hỗ trợ gợi ý. Mỗi tài nguyên LENEP được kiểm tra quyền sở hữu tại backend. [Xác thực Google ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
- Dùng Picker cùng phạm vi `drive.file`, với Picker App ID lấy từ số dự án Google Cloud. Dán URL thì thử đọc bằng kết nối hiện tại. `appNotAuthorizedToFile` dẫn đến Picker, sau đó chỉ tiếp tục nếu người dùng chọn đúng tệp và backend đọc được. Nếu có bằng chứng tài khoản thiếu quyền đọc, hướng dẫn đổi tài khoản hoặc xin quyền. Nếu Google chỉ trả `404` và chưa phân biệt được tệp thiếu quyền hay không tồn tại, hiển thị giới hạn đó và hướng dẫn kiểm tra quyền hoặc URL. [Phạm vi Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) · [Picker App ID](https://developers.google.com/workspace/drive/picker/reference/picker.pickerbuilder.setappid) · [Lỗi Drive](https://developers.google.com/workspace/drive/api/guides/handle-errors)
- Kiểm tra độc lập khả năng đọc, sửa, sao chép và tạo tệp trong thư mục đích. Tệp chỉ đọc nhưng sao chép được thì hướng dẫn tạo bản sao để đánh dấu. Trước khi lưu cấu hình, giải thích rằng ứng dụng sẽ ghi neo vào Docs. [Quyền theo thao tác trên tệp](https://developers.google.com/workspace/drive/api/reference/rest/v3/files) · [NamedRange](https://developers.google.com/workspace/docs/api/how-tos/named-ranges)
- Giữ refresh token hiện có nếu lần cấp lại thiếu trường này. Backend tự làm mới access token và chuyển trạng thái sang cần kết nối lại khi cấp quyền bị thu hồi. Chỉ cấp token ngắn hạn cho Picker của phiên tương ứng. Loại token, bí mật và nội dung tài liệu khỏi log và dữ liệu chẩn đoán. [OAuth cho ứng dụng web](https://developers.google.com/identity/protocols/oauth2/web-server)

### Ánh xạ vùng chọn, neo và định dạng

1. Lấy Docs với `includeTabsContent=true`, duyệt cả tab con. Mỗi đoạn văn có bản đồ từ các DOM text node chứa chữ tài liệu sang `documentId/tabId/segmentId/[startIndex,endIndex)`. Ghép các `TextRun` theo chuỗi gốc và đo độ dài UTF-16. Đảo hai đầu nếu chọn ngược, xử lý dấu tổ hợp và emoji, cắt ký tự kết thúc đoạn nếu người dùng chọn kèm. Chặn biên cắt đôi ký tự hiển thị, vùng rỗng, trùng/lồng, qua đoạn/ô hoặc có phần tử ngoài phạm vi v1. Mỗi mẫu đánh dấu trên một tab, trong đoạn văn, mục danh sách hoặc ô bảng đơn giản. [Cấu trúc tài liệu](https://developers.google.com/workspace/docs/api/concepts/structure) · [Tabs](https://developers.google.com/workspace/docs/api/how-tos/tabs)
2. Mỗi vị trí có một `NamedRange` với tên do LENEP sinh từ ID vị trí, không chứa nhãn người dùng hay dữ liệu hợp đồng. Khi mở nguồn hoặc bản sao, ánh xạ theo tab/phân đoạn tương ứng, xác minh đúng một neo có đúng một vùng liên tục và đối chiếu nội dung cùng ngữ cảnh. Giữ nháp và chỉ rõ vị trí cần đánh dấu lại nếu không xác định duy nhất. [NamedRange](https://developers.google.com/workspace/docs/api/how-tos/named-ranges)
3. Lập các thao tác Docs API từ tọa độ đích mới xác minh. Trong từng tab/phân đoạn, xử lý vùng từ cuối lên đầu. Văn bản thay thế dùng kiểu ký tự đầu tiên, với các thuộc tính Docs cho phép ghi. Nếu vùng gốc có nhiều kiểu chữ, báo rõ trong xem trước. Quản lý lại neo bị ảnh hưởng, kiểm tra sau ghi cả neo đã đổi và neo liền kề, rồi dùng kết quả đã kiểm tra làm cơ sở cho lần sau. Giữ nguyên phần khung và các cấu trúc ngoài vùng đã duyệt. [Batch và kiểm soát revision](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/batchUpdate)

### Quy tắc trường

- Mỗi trường dùng đúng một nguồn giá trị. `int` hỗ trợ nhập, tự tăng, tham chiếu số hoặc công thức. `float` hỗ trợ nhập, tham chiếu số hoặc công thức. `string` hỗ trợ nhập, tham chiếu chuỗi hoặc `WORDS`. `date` hỗ trợ nhập/chọn lịch, tham chiếu ngày, `TODAY()` và các phép cộng ngày, tháng, năm. Giữ số điện thoại, CCCD và mã có `0` đầu dưới dạng chuỗi. Báo lỗi ngay với chuỗi nhiều dòng và giữ nội dung nhập để sửa.
- Trường tùy chọn có ba ý định rõ ràng. *Giữ nội dung hiện tại* sinh 0 lệnh ghi và yêu cầu chọn giá trị cụ thể nếu các vị trí khác nhau mà có trường tham chiếu. *Gán giá trị* dựng chuỗi từ dữ liệu gốc, định dạng và thêm tiền tố/hậu tố một lần. *Xuất giá trị trống* bỏ tiền tố/hậu tố, cho phép trên bản sao và chặn ghi lên mẫu nếu mất neo. Khi dùng bản sao đó làm mẫu, chỉ rõ vùng cần đánh dấu lại. Trường số thiếu giá trị trong công thức là lỗi.
- Xây parser theo danh sách phép toán/hàm trong đặc tả. Lưu tham chiếu bằng ID, kiểm tra kiểu và đồ thị phụ thuộc, trả đường dẫn vòng lặp. Dùng Decimal xuyên suốt, đề xuất 50 chữ số có nghĩa cho tính trung gian và công bố giới hạn đầu vào, độ sâu, số mũ. Giá trị tính và chuỗi định dạng lưu riêng. Từ chối các phép ngoài miền xác định và kết quả thập phân gán vào `int` nếu chưa có phép chuyển đổi rõ ràng.
- `WORDS` tách chế độ đọc số thường và tiền tệ VND/USD. Số tiền hiển thị và số tiền bằng chữ cùng dùng giá trị đã chốt. Ngày biểu diễn bằng `YYYY-MM-DD`, cố định `TODAY()` theo múi giờ tại lúc bắt đầu lần cập nhật và kẹp ngày khi cộng tháng/năm vào cuối tháng đích.

### Xem trước, lưu và phục hồi

1. **Chốt bản xem trước.** Backend ghi `UpdateRun` và dấu vân tay ngữ nghĩa có phiên bản. Chuẩn hóa đệ quy tất cả tab/phân đoạn API đọc được, gồm thứ tự và cấu trúc tab, nội dung, bố cục, kiểu chữ, danh sách theo loại/cấp/thứ tự, bảng, đối tượng và neo. Thay ID nội bộ đổi qua sao chép bằng tham chiếu logic xác định được, giữ quan hệ giữa đối tượng và vị trí dùng nó. Giữ nguyên chuỗi nguồn, bỏ thuộc tính nhất thời như URL ảnh tạm và công bố phần không thể xác minh đầy đủ. Dùng bộ fixture kiểm tra cả trường hợp đổi ID hợp lệ và thay đổi nội dung/định dạng có ý nghĩa. [Tabs](https://developers.google.com/workspace/docs/api/how-tos/tabs)
2. **Ghi ý định và giữ số.** Trước khi ghi ra Google, lưu `SaveOperation` cùng dữ liệu ý định. Sau kiểm tra ban đầu, so phiên bản mốc và dành số trong giao dịch DB. Hai lần cập nhật có thể xem cùng số `126`, chỉ một thao tác được giữ số đó. Phiên còn lại phải duyệt bản xem trước mới. Các lần xem trước trong cùng một lần cập nhật dùng chung số dự kiến cho tới khi phải xác nhận lại mốc.
3. **Ghi vào tài liệu hiện có.** Xác nhận đúng đích và dùng `requiredRevisionId` của snapshot đích đã duyệt, gắn với kết nối Google tương ứng. Xung đột hoặc revision hết hiệu lực thì giữ đầu vào, đọc lại, đối chiếu vùng và yêu cầu duyệt bản xem trước mới. [Revision của tài liệu](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents) · [Batch update](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/batchUpdate)
4. **Tạo bản sao.** Kiểm tra revision và dấu vân tay nguồn ngay trước `files.copy`. Đặt `operationKey` trong `appProperties` ngay khi sao chép. Đọc lại bản sao với toàn bộ tab, đối chiếu với bản xem trước và kiểm tra lại nguồn sau sao chép để phát hiện thay đổi trong cửa sổ sao chép. Nếu hợp lệ, ghi bằng revision của bản sao. Nếu lệch, dừng ghi và yêu cầu xem trước lại. Chỉ tự đưa bản sao vào thùng rác khi xác minh đúng tệp của thao tác, chưa bàn giao, chưa chỉnh sửa sau bản sao gốc, chính sách dọn đã công bố và có `canTrash`. Nếu không chứng minh đủ, giữ tệp và hiện liên kết. [Sao chép tệp](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/copy) · [Quyền đưa tệp vào thùng rác](https://developers.google.com/workspace/drive/api/guides/delete)
5. **Đối soát khi mất phản hồi.** Ghi trạng thái sắp gọi và bằng chứng dự kiến trước từng lệnh ghi. Nếu mất phản hồi của `files.copy`, tra `appProperties` với `trashed=false`, đọc đủ trang. Một kết quả duy nhất đã xác minh từ phép tìm đầy đủ thì tiếp tục. Không có kết quả hoặc phép tìm chưa đầy đủ thì giữ trạng thái *Đang xác minh kết quả*, lưu lịch backoff và không sao chép lại khi kết quả còn mơ hồ. Nhiều kết quả hay hết hạn mức chuyển xử lý thủ công. Nếu mất phản hồi của Docs, đọc lại đích và đối chiếu bằng dấu vân tay, neo và trạng thái trước/sau dự kiến. Chỉ kết luận thành công khi đủ bằng chứng. [Danh sách tệp và incompleteSearch](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list)
6. **Tiếp quản và chốt.** `processingLease` hết hạn chỉ cho phép worker khác tiếp quản cùng thao tác. Worker dùng phiên bản lease để bảo vệ cập nhật trạng thái DB, và tiếp quản vào nhánh đối soát nếu lệnh Google có thể đã được gửi. `numberReservation` tồn tại độc lập. Xác nhận thành công mới chốt số một lần và ghi `OutputDocument`. Khi cần xử lý thủ công, cho xác nhận tiếp tục với đúng tệp đã tìm thấy hoặc hủy và ghi lịch sử bỏ số `126` để lần sau dùng `127`.

## Kiểm chứng thực tế ở mốc 2

1. Chuẩn bị một fixture được phép sửa với tab **Hợp đồng**, tab **Phụ lục**, hai chuỗi `125`, emoji, dấu tổ hợp, ranh chữ đậm/thường, danh sách, ô đơn giản, vùng một ký tự, hai vùng sát nhau và trường có hai vị trí. Dùng Google Cloud, hai tài khoản và thư mục test đã ghi trong thông số dự án.
2. Chạy từ vùng chọn DOM tới lưu cấu hình, đọc lại tìm neo, thay chuỗi ngắn bằng chuỗi dài, tạo bản sao, mở lại bản sao và cập nhật chính bản sao lần thứ hai. Ghi nhận tọa độ, phạm vi neo, kiểu chữ tại chỗ thay, các vùng liền kề và dấu vân tay phần khung. Đính kèm liên kết kết quả riêng tư mà người nghiệm thu có quyền mở.
3. Đối chiếu trên Google thật cách Picker trả quyền theo tệp và thư mục, dấu hiệu phân biệt thiếu grant với thiếu quyền đọc, hành vi `NamedRange`/ID qua sao chép và thay đổi biên, độ đầy đủ của API với header/footer, ảnh, bảng và tab con, cùng bằng chứng có thể dùng để đối soát lỗi ghi và dọn bản sao. Ghi rõ phần cần giả lập lỗi và phần không nằm trong dữ liệu Docs API đọc được.
4. Mốc này kết thúc bằng báo cáo và yêu cầu duyệt trước khi triển khai mốc 3. Nếu OAuth hoặc tài khoản thử chưa sẵn sàng, ghi rõ **chưa kiểm chứng trên Docs thật**, kèm bước còn thiếu và phần có thể kiểm tra độc lập bằng fixture.

Thông số kiểm thử hiện nằm trong `_/thongso.md` dưới dạng có cả thông tin xác thực. Trước khi dùng cấu hình thật, thu hồi các token thử đã ghi trong tệp, thay client secret và khóa mã hóa đã lưu dạng rõ, giới hạn Picker API key theo API và origin, rồi đưa cấu hình cần dùng vào biến môi trường hoặc kho bí mật. Loại tệp thông số và tệp môi trường thật khỏi Git. `.env.example` chỉ ghi tên biến và giá trị mẫu.

## Bộ nghiệm thu tối thiểu

| # | Kịch bản | Kết quả cần quan sát |
| --- | --- | --- |
| 1 | Hai tài khoản, trùng email mô phỏng, quyền đọc/sửa/sao chép, dán URL, token hết hạn hoặc bị thu hồi | Danh tính dùng `sub`, không tự gộp. Mỗi trường hợp thiếu quyền có chỉ dẫn phù hợp. Refresh giữ token cũ khi Google không cấp mới và chuyển sang cần kết nối lại nếu đã thu hồi. |
| 2 | Hai lần cập nhật liên tiếp, emoji, dấu tổ hợp, vùng một ký tự, hai vùng sát nhau, trường lặp | Đúng nội dung và kiểu chữ, mở lại và nhận diện đủ neo ở cả hai lần. |
| 3 | Giữ hiện tại, xuất trống, dán nhiều dòng, tham chiếu trường tùy chọn thiếu giá trị | Giữ hiện tại sinh 0 lệnh ghi và không nhân tiền tố/hậu tố. Xuất trống trên bản sao, chặn mất neo trên mẫu, giữ chuỗi lỗi để sửa và báo lỗi công thức. |
| 4 | Các phép tính biên và vòng lặp | `2^3^2=512`, `-2^2=-4`, `(-2)^2=4`, `QUOTIENT(-7,3)=-2`, `MOD(-7,3)=-1`, `ROUND(2.5,0)=3`, `ROUND(-2.5,0)=-3`, `ROUND(-2.4,0)=-2`, `0.1+0.2=0.3`. Tổng các khoản đã `ROUND` đúng và lỗi vòng lặp có đường dẫn. |
| 5 | Đọc số Việt/Anh và VND/USD | Fixture phủ `0, 15, 21, 24, 25, 105, 2026, 1.000.005, 1.000.000.000`, âm, thập phân và tùy chọn đọc. Với nghìn/linh, `2026` đọc “hai nghìn không trăm hai mươi sáu”. Số và chữ khớp sau làm tròn tiền tệ. |
| 6 | `31/01 + 1 tháng`, năm nhuận, lưu sau nửa đêm | Kẹp đúng ngày cuối tháng. Ngày dùng lúc lưu trùng ngày đã chốt trong bản xem trước. |
| 7 | Nguồn sửa sau xem trước ở cả hai nhánh, kể cả đổi loại danh sách | Chặn ghi hoặc dừng sao chép theo thời điểm xung đột. Giữ dữ liệu nhập để duyệt lại. |
| 8 | Phụ lục sửa trong lúc sao chép | Chặn ghi bản sao và hiển thị trạng thái yêu cầu xem lại. Đưa vào thùng rác khi đủ mọi điều kiện, nếu thiếu thì giữ và hiện liên kết. |
| 9 | Mất phản hồi sau tạo bản sao số `126`, phép tìm chưa đầy đủ, khởi động lại backend | Hiện đối soát với backoff, tiếp quản cùng thao tác và giữ quyền số. Có bằng chứng chốt `126` đúng một lần hoặc lịch sử bỏ `126`, cùng trạng thái tệp trên Drive. |
| 10 | Nhấn Lưu hai lần, hai phiên tranh `126`, mất phản hồi sau ghi Docs | Một ý định không ghi lặp. Chỉ một phiên đi tiếp với `126`. Nhánh mất phản hồi nhận diện hoặc chuyển đối soát, không ghi mù. |
| 11 | Dùng lại dữ liệu lịch sử sau khi đổi kiểu hoặc xóa trường | Chỉ nạp đầu vào thủ công tương thích, liệt kê trường bị bỏ qua và tính lại các giá trị phụ thuộc. |
| 12 | Phần khung và vùng ngoài phạm vi | Chuỗi `125` chưa đánh dấu, tab phụ, header/footer, ảnh và bảng phức tạp được bảo toàn. Báo cáo ghi phạm vi dữ liệu xác minh được qua API. |

Bàn giao mã nguồn, migration, `.env.example`, hướng dẫn OAuth/Picker/Docs/Drive, lệnh chạy và kiểm thử, cùng báo cáo nghiệm thu. Dùng chung một bộ ví dụ nghiệp vụ cho test cấp hàm, API và luồng giao diện. Dùng test tích hợp PostgreSQL cho tranh quyền giữ số và tiếp quản sau khi khởi động lại, cùng mô phỏng có kiểm soát cho lỗi mạng khó lặp trên Google.

## Skills của dự án

- Đăng nhập, OAuth, Picker và quyền theo tệp. [`lenep-google-access`](.agents/skills/lenep-google-access/SKILL.md)
- Ánh xạ UTF-16, neo, định dạng và bảo toàn tài liệu. [`lenep-google-docs`](.agents/skills/lenep-google-docs/SKILL.md)
- Công thức, ngày, đọc số và trường tùy chọn. [`lenep-field-rules`](.agents/skills/lenep-field-rules/SKILL.md)
- Lưu, kiểm soát xung đột, đối soát và giữ số. [`lenep-save-recovery`](.agents/skills/lenep-save-recovery/SKILL.md)
