# Thiết kế hai tính năng LENEP Premium

Bản đề xuất để duyệt trước khi triển khai. **Gợi ý đánh dấu** nằm trong trình tạo mẫu hiện tại. **Xuất hàng loạt** có màn hình riêng để nhập, kiểm tra và theo dõi dữ liệu. Một dòng hợp lệ trong lô tạo một bản sao Google Docs từ một phiên bản mẫu đã duyệt.

## 1. Quy tắc gợi ý vùng đánh dấu

Nút **Gợi ý đánh dấu** xuất hiện khi người dùng đang thiết lập mẫu và có quyền sửa. Sau khi quét tab đang mở, LENEP hiển thị danh sách gồm lý do đề xuất, ngữ cảnh, vùng sẽ thay, tên, mã và kiểu trường. Có hai nhóm **Đề xuất** và **Cần xem lại**. Người dùng có thể chọn nhiều mục trong nhóm đầu, sửa hoặc bỏ từng mục, chọn trường đã có, rồi bấm **Thêm vùng đã chọn**. Bước này cập nhật nháp. Chọn **Lưu cấu hình** để ghi neo vào Docs.

Trong các ví dụ dưới đây, `⟦…⟧` chỉ phần LENEP đề xuất thay. Ký hiệu minh họa nằm ngoài nội dung tài liệu.

| Quy tắc | Cách áp dụng | Ví dụ và kết quả cần thấy |
| --- | --- | --- |
| G01. Nhãn và giá trị trên cùng dòng | Nhận diện nhãn rõ trước dấu hai chấm hoặc dấu bằng. Cắt khoảng trắng ở hai đầu vùng. Dấu phân cách và nhãn ở ngoài vùng. | `Khách hàng: ⟦Công ty Sao Mai⟧` → tên **Khách hàng**, kiểu văn bản. `Số tiền = ⟦125.50⟧` → ứng viên số. |
| G02. Nhiều cặp trên một dòng | Chia vùng ở dấu phân cách có nhãn tiếp theo rõ ràng, chẳng hạn dấu gạch đứng hoặc dấu chấm phẩy. Dấu phẩy bên trong giá trị được giữ. | `Địa chỉ: ⟦12 Lê Lợi, Quận 1⟧ \| MST: ⟦0012345678⟧` → hai ứng viên. Dấu phẩy thuộc địa chỉ. |
| G03. Chỗ giữ chỗ có cấu trúc | Nhận diện `{{ma_truong}}` trong một khối hợp lệ. Chọn cả cặp ngoặc. Nếu mã trùng duy nhất một trường hiện có, đề xuất gắn vào trường đó. Mã chưa tồn tại mặc định là văn bản nếu thiếu căn cứ nhận diện kiểu. | `Kính gửi ⟦{{khach_hang}}⟧,` → lấy cả ngoặc, giữ dấu phẩy. Hai token `{{khach_hang}}` đề xuất chung một trường, kể cả khi nằm trong hai câu khác nhau. |
| G04. Bảng nhãn và giá trị | Với bảng đơn giản, dùng nhãn ô bên trái để gợi ý vùng chữ trong ô bên phải nếu cặp ô rõ ràng. Với bảng có tiêu đề và nhiều dòng dữ liệu, chỉ đề xuất ứng viên ở mức cần xem lại, vì các dòng có thể là các đối tượng độc lập. | Hàng hai ô `Ngày ký` và `⟦2026-11-30⟧` → vùng chỉ nằm trong ô giá trị. Bảng `Tên \| Vai trò` có hai dòng Nguyễn An và Trần Bình → hiện mỗi vị trí riêng để duyệt. |
| G05. Nhận diện trong văn xuôi | Đưa vào **Cần xem lại** khi mẫu câu cung cấp vị trí tương đối rõ. Khi một câu có nhiều cách tách, hiển thị ngữ cảnh để người dùng chọn tay. | `Hợp đồng ký ngày ⟦30/11/2026⟧ tại Hà Nội.` → gợi ý ngày ký, giữ phần `tại Hà Nội`. Đoạn mô tả nhiều người và nhiều ngày cần chọn thủ công nếu thiếu nhãn xác định. |
| G06. Vùng trống và phần khung | Chỉ tạo ứng viên có chữ thay được. Bỏ qua tiêu đề, số điều khoản và chữ cố định khi thiếu tín hiệu của trường. | `Ngày ký:` → chưa tạo vùng, có thể đặt `{{ngay_ky}}` trong Docs. `Điều 2. Thanh toán` → giữ nguyên cả dòng. |
| G07. Mã, số điện thoại và số 0 đầu | Tín hiệu từ nhãn định danh và chuỗi có số 0 đầu được ưu tiên khi suy ra kiểu văn bản. | `Mã hồ sơ: ⟦00125⟧` và `SĐT: ⟦0901234567⟧` → văn bản. `Số lượng: ⟦125⟧` → số nguyên. |
| G08. Dấu thập phân, hàng nghìn và tiền tệ | Nhận diện số có cách viết rõ. Nếu một dấu phân cách có thể là dấu thập phân hoặc hàng nghìn, yêu cầu chọn định dạng. Đưa phần đơn vị ra ngoài vùng khi đơn vị là chữ bên cạnh và định dạng trường sẽ chỉ xuất số. | `Phí: ⟦1.250,50⟧ USD` → thập phân theo VI với hai chữ số lẻ, giữ hậu tố ` USD`. `Phí: ⟦1.500⟧` → **Cần xem lại**. Nếu muốn LENEP xuất cả đơn vị, chọn cả `1.250,50 USD` và cấu hình đầu ra tương ứng để đơn vị chỉ xuất hiện một lần. |
| G09. Ngày rõ và ngày mơ hồ | Kiểm tra ngày thực tồn tại. Tự gợi ý với ISO hoặc khi chỉ một cách đọc hợp lệ. Nếu hai cách đọc cho ngày khác nhau, yêu cầu chọn thứ tự ngày tháng. | `2026-11-30` → ISO. `29/11/2026` → ngày/tháng. `03/04/2026` → hỏi ngày 3 tháng 4 hay ngày 4 tháng 3. `31/02/2026` → báo giá trị ngày không hợp lệ. |
| G10. Cùng nội dung, khác ngữ nghĩa | Trùng chữ là tín hiệu để hiển thị vị trí liên quan. Chỉ đề xuất dùng chung khi mã giữ chỗ khớp hoặc nhãn và ngữ cảnh cùng chỉ một trường. Khi khác nhãn hoặc khác bên trong hợp đồng, giữ riêng để người dùng quyết định. | `Khách hàng: Nguyễn An` và `Người đại diện: Nguyễn An` → hai trường. Hai dòng có nhãn `Khách hàng` trong cùng ngữ cảnh → gợi ý liên kết để duyệt. `Nguyễn Anh` nằm ngoài nhóm `Nguyễn An`. |
| G11. Bảo toàn phạm vi và chữ nguồn | Mỗi ứng viên nằm trong một đoạn, mục danh sách hoặc ô đơn giản của tab đang chọn. Tọa độ lấy từ nguyên văn UTF-16 và phải ở biên ký tự hiển thị. Bỏ vùng chứa cấu trúc hay kiểu chữ LENEP chưa hỗ trợ. Báo khi thay vùng có nhiều kiểu chữ. | `Nhãn: ⟦📄 Việt Nam⟧` → chọn trọn emoji và dấu tổ hợp. Không ghép chữ ở hai ô thành một vùng. Nếu vùng gồm chữ đậm rồi chữ thường, bản xem trước báo chữ thay thế dùng kiểu của ký tự đầu tiên. |
| G12. Vùng trùng hoặc chồng lấn | Giữ vùng đã đánh dấu. Nếu hai quy tắc đưa ra cùng một vùng, chỉ hiện một ứng viên với các lý do đã tìm được. Nếu ứng viên giao nhau, ưu tiên chỗ giữ chỗ rõ hoặc nhãn cụ thể hơn, đồng thời cho phép người dùng đổi lựa chọn. | `Mã: {{ma_ho_so}}` → chỉ một gợi ý cho cả token. Nếu `00125` đã là vùng của **Mã hồ sơ**, quét lại không tạo thêm vùng chồng lên đó. |
| G13. Tên, mã và nguồn mặc định | Tên lấy từ nhãn hoặc mã giữ chỗ. Mã đề xuất duy nhất trong mẫu. Nếu gắn vào trường đã có, giữ nguyên định nghĩa trường. Trường mới mặc định nhập thủ công và có thể đổi tính bắt buộc khi duyệt. | `Số hợp đồng: 125` → đề xuất số nguyên nhập thủ công. Người dùng bật **Tự tăng +1** nếu đây thực sự là số hợp đồng. `Hết hạn: 30/11/2027` → gợi ý ngày, chỉ chuyển sang **Ngày ký + 12 tháng** sau khi người dùng đặt quy tắc. |
| G14. Tài liệu đổi khi đang duyệt | Gắn lượt gợi ý với phiên bản nguồn. Trước khi thêm vùng, kiểm tra lại phiên bản và vùng chọn. Nếu phiên bản đổi, nạp nội dung mới và giữ các quyết định còn xác minh được, yêu cầu xác nhận lại các vùng ảnh hưởng. | Người khác sửa `Khách hàng: Nguyễn An` thành `Khách hàng: Trần Bình` khi đang duyệt → mở lại đúng vị trí trên bản mới để xác nhận, tránh ghi neo theo tọa độ cũ. |

Chỗ giữ chỗ có mã hợp lệ và cặp nhãn với giá trị rõ đi vào **Đề xuất**. Văn xuôi, ngày hoặc số mơ hồ, cột bảng có nhiều đối tượng và liên kết theo ngữ cảnh yếu đi vào **Cần xem lại**. Kiểm tra phạm vi áp dụng trước khi xếp nhóm. Bản đầu có thể dùng quy tắc xác định và tái sử dụng kiểm tra vùng hiện có. Một mẫu hiện có giới hạn 80 trường và 80 vị trí, nên hiển thị số vùng đã chọn và phần còn có thể thêm trong lúc duyệt. [Gợi ý trường](src/web/mark-suggestion.ts) · [Kiểm tra vùng Google Docs](src/core/docs.ts) · [Quy tắc trường](src/core/fields.ts)

## 2. Màn hình Xuất hàng loạt

Đề xuất **một màn hình riêng**. Có hai lối vào dẫn tới cùng màn hình. **Tài liệu của tôi → Tùy chọn tài liệu → Xuất hàng loạt** mở với mẫu đã chọn. **Lịch sử cập nhật → Lô tài liệu** mở danh sách lô và cho tạo mới hoặc tiếp tục nháp. Bố cục này có chỗ cho bảng rộng, xem trước từng dòng và theo dõi nhiều lượt lưu. Có thể đóng rồi mở lại đúng lô.

~~~text
Xuất hàng loạt                 Mẫu: Hợp đồng dịch vụ       Đã lưu nháp
1. Nguồn dữ liệu    2. Ghép cột    3. Kiểm tra và duyệt    4. Kết quả

Dữ liệu nguồn                         Ghép cột với trường
[Dán bảng] [Thêm dòng]                Mã hồ sơ      ←  Ma HS
Tất cả 3   Có lỗi 1                   Khách hàng    ←  Tên khách hàng
                                      Ngày ký       ←  Ngay ky
Dòng  Mã HS  Tên khách hàng    Phí    Phí           ←  Phí (VND)
 2    00125  Công ty Sao Mai   …      Ghi chú       ←  Ghi chú
 3    00126  Công ty Bình Minh …      Số HĐ         Tự tăng
 4    00127  Thiếu tên         …      Bằng chữ      Tính từ Phí

[Xem trước dòng đang chọn]                  [Tiếp tục kiểm tra]
~~~

| Bước | Bố cục trên máy tính | Hành động và trạng thái |
| --- | --- | --- |
| 1. Nguồn dữ liệu | Chọn mẫu, sau đó chọn **Tạo bảng trong LENEP**, **Google Sheets** hoặc **Tải CSV**. Vùng dưới hiện bảng xem thử và thông tin nguồn. | Chọn tab, vùng ô và dòng tiêu đề với Sheets. Xác nhận dấu phân cách và dòng tiêu đề với CSV. Với bảng LENEP, bắt đầu nhập ngay. |
| 2. Ghép cột | Bảng nguồn ở trái, danh sách trường ở phải. Chọn dòng để xem giá trị từ cột nguồn sẽ đi vào mỗi trường như thế nào. | Duyệt gợi ý ghép, đổi cột, đặt cách đọc số/ngày và cách xử lý ô trống. Xem nhóm trường tự động ở chế độ chỉ đọc. |
| 3. Kiểm tra và duyệt | Bảng có bộ lọc **Có lỗi**, **Hợp lệ**, **Không xuất**. Chọn một dòng để mở nội dung trước/sau. Khối cuối màn hình hiện tên bản sao, thư mục, mẫu và số dòng sẽ chạy. | Sửa dữ liệu trong nháp hoặc nạp lại nguồn. Duyệt các dòng hợp lệ đã chọn. Khi còn lỗi, nút xác nhận ghi rõ **Tạo 2 tài liệu** và số dòng bị loại. |
| 4. Kết quả | Bảng trạng thái mỗi dòng gồm khóa hồ sơ, tên, số hợp đồng, trạng thái và liên kết kết quả. | Lọc các dòng lỗi hoặc cần đối soát. Tiếp tục thao tác đang có hoặc sửa và chạy lại dòng đủ điều kiện. Hiện trạng thái chung của lô khi quay lại từ lịch sử. |

Trên điện thoại, chuyển hai cột của bước 2 thành hai khung **Dữ liệu** và **Ghép cột**. Ở bước 3 và 4, dùng danh sách dòng với mã hồ sơ, tên, trạng thái và nút mở chi tiết. Giữ thanh bước và nút tiếp tục ở vị trí dễ thấy khi cuộn. Các ô lỗi có thông báo bằng chữ và tên trường để tìm lại bằng bàn phím hoặc trình đọc màn hình.

## 3. Ba nguồn dữ liệu

| Nguồn | Khi dùng | Cách cập nhật |
| --- | --- | --- |
| Bảng trong LENEP | Lập danh sách ngay trên web hoặc cần sửa nhanh từng ô trước khi xuất | Sửa trực tiếp trong nháp của lô |
| Google Sheets | Có bảng chung dùng lại qua nhiều đợt | Bấm **Làm mới từ Sheets**, xem thay đổi rồi áp dụng vào nháp |
| CSV | Nhận dữ liệu xuất từ Excel, CRM hoặc phần mềm khác | Tải tệp thay thế và duyệt lại cách ghép nếu tiêu đề đổi |

### Tạo bảng ngay trong LENEP

1. Chọn mẫu và **Tạo bảng trong LENEP**. LENEP sinh một cột cho mỗi trường nhập tay, theo thứ tự mẫu, với tên, kiểu và dấu bắt buộc. Có thể thêm cột nội bộ như **Mã dòng** để tìm kiếm và đối chiếu.
2. Nhập từng dòng, nhân đôi dòng để đổi vài giá trị, hoặc dán một khối ô từ bảng tính. Nếu khối dán có tiêu đề, chọn ghép theo tiêu đề. Nếu khối dán chứa dữ liệu thuần, chọn ô bắt đầu và xem trước vùng sẽ được điền trước khi xác nhận.
3. LENEP kiểm tra kiểu ngay tại ô. Ngày dùng ô chọn ngày và xem giá trị đã hiểu. Cột mã giữ chữ `00125`. Trường tự động nằm trong phần xem trước dòng. Bảng là nháp của lô, có thể lưu rồi quay lại sửa.
4. Cột sinh từ mẫu gắn trực tiếp với **ID trường**. Đổi tên hoặc đổi thứ tự hiển thị vẫn giữ liên kết. Nếu trường bị xóa, đổi kiểu hoặc chuyển sang tự động, báo tại cột và yêu cầu duyệt trước khi chạy.

Ví dụ, dán ba dòng vào bảng đã có **Mã hồ sơ**, **Khách hàng**, **Ngày ký**, **Phí**. Một dòng thiếu khách hàng sẽ có lỗi ở đúng ô và vẫn giữ các giá trị khác. Có thể sửa tại chỗ rồi xem trước trong cùng màn hình. Cách này phù hợp với lô lập ngay trong LENEP hoặc dữ liệu cần chỉnh nhanh trước khi xuất.

### Nhập từ Google Sheets

1. Chọn tệp Sheets trong Google Picker, hoặc dán liên kết rồi chọn đúng tệp trong Picker nếu chưa được cấp quyền. Bổ sung loại tệp Sheets vào Picker và bật Sheets API trong dự án Google. Sheets API chấp nhận scope `drive.file` cho thao tác đọc đề xuất. [Tài liệu scope của spreadsheets.get](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/get#authorization-scopes) · [Hướng dẫn Google về Picker với Sheets](https://developers.google.com/workspace/sheets/api/guides/migration)
2. Chọn tab, ví dụ **Tháng 11**, vùng **A2:E5**, và đánh dấu hàng 2 là tiêu đề. Lưu mã tệp, `sheetId` và cấu hình vùng, hiện tên tab để người dùng nhận ra. Đọc lại lược đồ vùng khi làm mới để phát hiện cột bị chèn, mất hoặc đổi tên. Nếu vùng cố định không bao gồm các cột sau khi di chuyển, yêu cầu chọn lại vùng.
3. Đọc giới hạn theo vùng và lấy các thuộc tính ô cần thiết. Với văn bản và định danh, dùng giá trị chuỗi hoặc dạng hiển thị phù hợp đã cho người dùng xem. Với số, lấy giá trị tính được và chuẩn hóa theo kiểu trường. Với ô ngày thật, dùng kiểu định dạng ngày và giá trị ngày của Sheets để chuyển thành ngày lịch. Với cột ngày lưu bằng chữ, áp dụng định dạng nhập đã chọn. Công thức trên Sheet cung cấp giá trị kết quả, ô có lỗi công thức được báo theo vị trí. [Dữ liệu ô Google Sheets](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/cells) · [Tùy chọn đọc giá trị](https://developers.google.com/workspace/sheets/api/reference/rest/v4/ValueRenderOption)
4. Trong nháp có nút **Làm mới từ Sheets**. LENEP đọc lại vùng và cho xem các cột, dòng hoặc giá trị đã đổi trước khi áp dụng vào nháp. Nếu có cột khóa hồ sơ hợp lệ, dùng khóa để so dòng qua các lần làm mới. Khi không có khóa ổn định, hiển thị việc làm mới như một bản dữ liệu mới để duyệt. Khi người dùng xác nhận chạy, lô dùng dữ liệu đã chốt. Kết quả vẫn ở LENEP trong bản đầu.

Ví dụ, khóa **Ma HS** của dòng `00125` vẫn giữ nguyên khi người dùng sắp xếp lại các dòng và tăng phí từ **1.250.000** lên **1.350.000**. LENEP hiển thị đúng một giá trị phí thay đổi cho hồ sơ đó ở bản làm mới. Nếu người dùng đã duyệt chạy với **1.250.000**, tài liệu trong lô đang chạy vẫn dùng số tiền đã duyệt.

Google hỗ trợ gắn developer metadata với cột. Có thể xem xét ở giai đoạn sau nếu cần giữ liên kết khi người dùng thường xuyên đổi tiêu đề. Giải pháp này cần ghi metadata vào Sheet. Phương án bản đầu lưu cấu hình ghép ở LENEP và chỉ đọc Sheets. [Developer metadata trong Google Sheets](https://developers.google.com/workspace/sheets/api/guides/metadata)

### Nhập từ CSV

1. Tải tệp lên, xem thử dữ liệu và xác nhận dòng tiêu đề. Bản đầu nhận UTF-8, gồm tệp có BOM. Có thể gợi ý dấu phẩy, chấm phẩy hoặc tab dựa trên các bản ghi đọc được rồi để người dùng xác nhận. Tệp không có tiêu đề được hiển thị theo **Cột 1**, **Cột 2** và yêu cầu ghép thủ công.
2. Phân tích CSV đúng cấu trúc ô có dấu ngoặc kép, dấu phân cách trong ô, dấu ngoặc kép được thoát và ô nhiều dòng. Ví dụ `"Công ty Sao Mai, Chi nhánh 1"` là một ô. Nếu ô nhiều dòng được gán cho một trường Docs hiện chỉ hỗ trợ một dòng, báo lỗi ở ô. Giữ dữ liệu gốc để người dùng sửa. [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180.html)
3. Đọc các ô thành chuỗi trước rồi chuyển kiểu theo trường đã ghép. Với cột định danh, `00125` giữ nguyên. Giá trị `1.250` cần xác nhận cách đọc nếu có nhiều nghĩa theo cấu hình. Nếu lúc xuất CSV phần mềm nguồn đã đổi `00125` thành `125`, người dùng sửa lại từ nguồn hoặc trong bảng nháp.
4. CSV là dữ liệu tại lúc tải lên. Lần sau dùng **Thay tệp CSV**, so tiêu đề với cấu hình ghép đã lưu và duyệt lại cột thay đổi. Dòng đã chạy vẫn gắn với dữ liệu của lô đã duyệt.

~~~csv
Ma HS,Tên khách hàng,Ngay ky,Phí (VND),Ghi chú
00125,"Công ty Sao Mai, Chi nhánh 1",30/11/2026,1.250.000,
00126,Công ty Bình Minh,03/04/2026,850.000,Gửi bản giấy
~~~

LENEP đọc mỗi bản ghi thành năm cột. Cột đầu giữ nguyên `00125`. Cột tên chứa trọn phần `Chi nhánh 1`. Ô cuối của dòng đầu trống, được xử lý theo quy tắc của **Ghi chú**.

## 4. Ghép cột, làm mới và chốt dữ liệu

Trường ở Docs có một **ID ổn định** và có thể liên kết nhiều vùng. Bộ ghép luôn trỏ tới ID trường. Một cột **Tên khách hàng** vì thế có thể điền tất cả các vị trí đang dùng trường **Khách hàng**. Tên và mã trường giúp đề xuất ghép. Tên và vị trí cột nguồn giúp nhận diện lại cột.

| Quy tắc ghép | Cách xử lý | Ví dụ |
| --- | --- | --- |
| M01. Tái sử dụng cặp ghép đã duyệt | Với bảng LENEP, dùng ID cột và ID trường. Với Sheets hoặc CSV có tiêu đề, lưu nhãn nguồn đã xác nhận và vị trí gần nhất để chẩn đoán. Chỉ tự nhận lại bằng tiêu đề đã duyệt khi tiêu đề chuẩn hóa còn duy nhất và trường vẫn tương thích. | Cột **Tên khách hàng** chuyển từ B sang D → tìm lại ở D. Nếu tiêu đề đổi thành **Tên bên mua**, coi đó là cột mới cần xác nhận, kể cả khi vẫn ở B. |
| M02. Ghép theo mã, tên và bí danh | Ưu tiên mã trường khớp duy nhất, rồi tên hiển thị khớp duy nhất, rồi bí danh đã xác nhận. Chuẩn hóa dấu tiếng Việt, chữ hoa, chữ thường, khoảng trắng và dấu phân cách để tìm ứng viên. Nếu chuẩn hóa sinh nhiều ứng viên, yêu cầu chọn. | `ngay_ky` hoặc `Ngay ky` → đề xuất **Ngày ký**. `Tên bên mua` → chỉ tự đề xuất theo bí danh đã lưu hoặc hiện để người dùng chọn lần đầu. |
| M03. Tiêu đề trùng hoặc thiếu | Hiện chữ cái cột và dữ liệu mẫu. Với cột trùng, lựa chọn theo vị trí chỉ có hiệu lực cho bản dữ liệu hiện tại. Khi thay tệp hoặc làm mới, yêu cầu xác nhận lại nếu vẫn mơ hồ. | Có hai cột **Ngày** ở B và E → hiện B có ngày ký, E có ngày giao hàng. Nếu lần sau bỏ hoặc đổi chỗ một cột, tránh lấy B hoặc E chỉ vì vị trí cũ. |
| M04. Một nguồn cho mỗi trường nhập tay | Một trường lấy từ một cột hoặc một giá trị chung cho cả lô. Nhiều vị trí liên kết dùng chung nguồn. Các trường tự động hiển thị cách tính và có thể không cần cột nguồn. | **Khách hàng** lấy từ cột B, điền cả tiêu đề và phần ký. **Loại hợp đồng** dùng chung `Dịch vụ`. **Số HĐ** tự tăng, **Bằng chữ** tính từ **Phí**. |
| M05. Thiếu cột, thiếu ô và giá trị không hợp lệ | Cột chưa ghép của trường bắt buộc chặn bước duyệt, trừ khi đã đặt giá trị chung. Ô bắt buộc trống hoặc sai kiểu chặn dòng. Ô tùy chọn dùng quy tắc đã duyệt, mặc định đề xuất **Giữ nội dung hiện tại**. | Thiếu toàn bộ cột **Ngày ký** → chọn cột khác hoặc ngày chung. Dòng 4 thiếu khách hàng → chỉ dòng 4 lỗi. Ghi chú trống → giữ chữ cũ hoặc xuất trống theo cấu hình đã duyệt. |
| M06. Đổi mẫu hoặc đổi kiểu dữ liệu | Phiên bản mới cho phép giữ liên kết khi ID, kiểu và nguồn nhập còn tương thích. Nếu trường bị xóa, đổi kiểu hoặc thành trường tự động, đánh dấu cặp ghép cần duyệt lại. | Đổi tên **Khách hàng** thành **Bên mua** mà giữ ID → vẫn lấy cùng cột. Đổi **Phí** từ số thành văn bản → xem lại cách đọc và mẫu giá trị. |
| M07. Định danh dòng và tránh tạo trùng | Lưu ID nội bộ cho mỗi dòng của lô. Nếu người dùng chọn cột khóa nghiệp vụ, kiểm tra khóa duy nhất và dùng để đối chiếu khi làm mới. Gắn thao tác lưu bền vững với dòng đã duyệt. | Hai dòng cùng `00125` có lỗi nếu cột **Mã hồ sơ** được chọn làm khóa. Dòng `00125` đã xuất xong vẫn mở đúng bản sao khi tiếp tục cùng lô. Một lô mới được người dùng duyệt là một lượt xuất riêng. |

### Ví dụ xuyên suốt

Mẫu **Hợp đồng dịch vụ** có các trường nhập tay `ma_ho_so`, `khach_hang`, `ngay_ky`, `phi`, `ghi_chu`. Trường **Số HĐ** tự tăng. Trường **Bằng chữ** tính từ **Phí** theo định dạng tiền của mẫu. Nhập dữ liệu sau bằng một trong ba nguồn.

| Ma HS | Tên khách hàng | Ngay ky | Phí (VND) | Ghi chú |
| --- | --- | --- | --- | --- |
| 00125 | Công ty Sao Mai, Chi nhánh 1 | 30/11/2026 | 1.250.000 |  |
| 00126 | Công ty Bình Minh | 03/04/2026 | 850.000 | Gửi bản giấy |
| 00127 |  | 30/11/2026 | 900.000 |  |

1. Duyệt cặp **Ma HS → Mã hồ sơ** và lưu bí danh cho mẫu. Chọn **Tên khách hàng → Khách hàng**, **Ngay ky → Ngày ký** và **Phí (VND) → Phí**. Chọn ngày **DD/MM/YYYY** cho cột ngày dạng chữ và định dạng số **VI** cho cột phí dạng chữ. Ô ngày Sheets được nhập đúng kiểu ngày dùng giá trị ngày thực của ô.
2. Khi xem trước, dòng `00125` giữ số 0 đầu, điền tên đầy đủ gồm dấu phẩy, tính phí là `1250000` và giữ ghi chú gốc theo mặc định đã duyệt. Dòng `00126` hiển thị ngày **3 tháng 4 năm 2026**. Dòng `00127` hiện lỗi **Thiếu Khách hàng**.
3. Chọn hai dòng hợp lệ. Nếu mốc kế tiếp là `126` và lô cấp số theo thứ tự đã xác nhận, hai số dự kiến là `126` và `127`. Khi xếp thao tác lưu, xác nhận lại mốc. Nếu một phiên khác đã dùng số dự kiến, hiển thị số mới và yêu cầu duyệt lại phần bị ảnh hưởng trước khi xuất, kể cả tên tệp có chèn số.
4. Khi xếp lưu thành công, chốt dữ liệu và phiên bản mẫu. Từng dòng dùng quy trình tạo bản sao và đối soát hiện có. Nếu mất phản hồi, theo dõi cùng thao tác lưu. Nếu có lỗi chắc chắn trước bước tạo tệp, cho sửa và duyệt lại dòng. Nếu thao tác có thể đã tạo tệp hoặc giữ số, đối soát hoặc xử lý số trước khi tiếp tục.
5. Nếu ở bước nháp người dùng chuyển cột **Phí (VND)** sang trước cột **Ngay ky**, lần làm mới có thể khôi phục cặp ghép theo tiêu đề duy nhất. Nếu đổi **Phí (VND)** thành **Giá trị hợp đồng**, màn hình báo cần xác nhận lại. Khi lô đã chạy, hai thay đổi này được áp dụng qua một lượt duyệt dữ liệu mới.

## 5. Nghiệm thu thiết kế

1. Dùng một Google Docs giả chứa `{{khach_hang}}`, hai vị trí trùng chữ khác nhãn, emoji và tiếng Việt có dấu tổ hợp, một bảng đơn giản và ngày mơ hồ. Đi lần lượt theo G01–G14. Kết quả đúng là xác định được phần chữ, kiểu đề xuất, nhóm cần duyệt và quy tắc xử lý cho từng ví dụ.
2. Dùng ba bản dữ liệu giả giống ví dụ. Tạo bảng trong web, đọc một Sheet thử và nhập một CSV có tên công ty trong dấu ngoặc kép. Kết quả đúng là cùng giá trị đầu ra giữa ba nguồn, giữ `00125`, báo dòng thiếu khách hàng và đọc đúng ngày sau khi xác nhận định dạng.
3. Đảo cột, đổi tiêu đề, tạo hai tiêu đề trùng, đổi tên trường và đổi kiểu trường. Kết quả đúng là chỉ khôi phục cặp ghép còn xác định duy nhất. Các cặp mơ hồ hoặc không còn tương thích có thông báo ngay tại trường.
4. Duyệt hai dòng hợp lệ, sửa Sheet sau khi duyệt và mô phỏng mất phản hồi khi lưu. Kết quả đúng là lô dùng giá trị đã chốt, dòng lỗi không chạy, thao tác đang đối soát giữ cùng mã, và mỗi dòng hoàn tất có một liên kết.
5. Khi có bản triển khai, thử Picker với Sheet chỉ đọc đã chia sẻ, quyền thư mục đích, chạm và lọc dòng trên điện thoại. Đo riêng thời gian thao tác và thời gian xử lý nền. Với tính năng gợi ý, đếm thêm các vùng bỏ sót, sai biên và gộp nhầm để so với đánh dấu tay.

Các mục trên mô tả ca kiểm thử cho bản triển khai Premium. Kiểm tra thực tế với Google Sheets và thao tác trên màn hình mới sẽ thực hiện khi có tính năng chạy được. [Kịch bản sử dụng LENEP v1](KICH_BAN_SU_DUNG.md) · [Hướng dẫn nghiệm thu v1](HUONG_DAN_NGHIEM_THU.md)
