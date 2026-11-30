# Kế hoạch bán gói tiện ích LENEP

Đề xuất mở bán thử tại Việt Nam với hai lựa chọn **Miễn phí** và **Premium cá nhân trả trước**. Premium gồm **Gợi ý đánh dấu** và **Xuất hàng loạt** từ bảng trong LENEP, Google Sheets hoặc CSV. Đợt đầu có thể thu tiền theo từng kỳ và cho người dùng chủ động gia hạn. Xem xét gói bổ sung sản lượng và gói nhóm sau khi có dữ liệu sử dụng và yêu cầu cụ thể.

LENEP đã có tài khoản, quyền Google theo từng tệp, hai tính năng Premium, lịch sử và hàng đợi đối soát lưu. Quyền Premium hiện được bật bằng biến môi trường theo ID tài khoản. Hệ thống cần thêm quyền có kỳ hạn trong PostgreSQL, đơn hàng, xác nhận thanh toán, trang tự phục vụ và công cụ hỗ trợ vận hành. Hai tính năng mới cũng cần nghiệm thu với Google thật trước khi đưa vào gói bán. [Thiết kế Premium](THIET_KE_PREMIUM.md) · [Hướng dẫn nghiệm thu](HUONG_DAN_NGHIEM_THU.md#6-nghiệm-thu-lenep-premium)

## 1. Chốt sản phẩm, gói và giá

| Gói | Giá trị người mua nhận | Việc cần chốt |
| --- | --- | --- |
| Miễn phí | Tạo mẫu, nhập dữ liệu và cập nhật từng tài liệu theo luồng hiện có | Phạm vi dùng thử, cách giới thiệu Premium trong app |
| Premium cá nhân | Gợi ý vùng, xuất hàng loạt qua ba nguồn và xem lịch sử lô | Mức giá, độ dài kỳ, hạn mức xuất trong kỳ, chính sách gia hạn, hoàn tiền và hỗ trợ |
| Bổ sung sản lượng | Mua thêm lượt xuất khi còn quyền Premium | Có cần bán riêng hay chuyển lên gói cao hơn, thứ tự tiêu hao và thời hạn lượt mua thêm |
| Nhóm hoặc doanh nghiệp | Quản lý chỗ ngồi, phân quyền và quy trình mua chung | Chỉ mở sau khi có thiết kế tổ chức, quyền truy cập và cách cô lập dữ liệu giữa các nhóm |

Giữ giới hạn kỹ thuật hiện tại **100 dòng và 80 cột mỗi lô** khi bắt đầu. Hạn mức thương mại theo kỳ là phép đo riêng. Dùng dữ liệu thử nghiệm để đo số tài liệu trung vị theo khách hàng, số lần xuất mỗi tháng, tỷ lệ gặp lỗi, chi phí Google và hạ tầng nếu có, phí thanh toán và công hỗ trợ. Chốt giá sau khi biết chi phí phục vụ và có phản hồi từ khách hàng thử.

**Kết quả bàn giao** gồm bảng tính năng, kỳ hạn, chính sách khi chạm hạn mức và giá hiển thị bằng VND có cách thể hiện thuế, hóa đơn phù hợp với chủ thể bán. Giá tại thời điểm đặt mua được ghi vào đơn để đối soát đơn cũ khi bảng giá thay đổi.

## 2. Quản lý quyền, thời hạn và hạn mức trong ứng dụng

1. Tạo danh mục gói và bảng quyền theo ID tài khoản LENEP. Mỗi lượt cấp lưu gói, nguồn cấp, thời điểm bắt đầu, thời điểm hết hạn, trạng thái và lịch sử thay đổi. Di chuyển quyền người dùng thử từ biến môi trường sang cấp quyền có thời hạn. Giữ cơ chế mở toàn bộ cho môi trường thử.
2. Kiểm tra quyền phía máy chủ khi gọi chức năng Premium và khi xác nhận lô. Khi hết hạn, người dùng vẫn xem lịch sử và liên kết kết quả hiện có theo quyền Google. Lô đã được chấp nhận tiếp tục lưu và đối soát. Lượt tạo lô mới hoặc xác nhận lô nháp chờ gia hạn.
3. Nếu bán theo hạn mức, giữ trước số lượt của các dòng hợp lệ khi xác nhận lô để hai phiên không dùng quá hạn mức. Chỉ chốt một lượt khi có bằng chứng dòng đã xuất thành công. Trả lại lượt nếu dòng chắc chắn không tạo kết quả. Giữ chỗ khi kết quả còn cần đối soát. Tách lượt sử dụng gói khỏi số thứ tự hợp đồng.
4. Quy định khi mua thêm hoặc gia hạn trước hạn. Đề xuất cộng kỳ vào ngày hết hạn hiện tại nếu quyền vẫn còn hiệu lực. Nếu đã hết hạn, kỳ mới tính từ thời điểm đã xác minh thanh toán. Ghi rõ ngày hết hạn trên trang tài khoản.

**Điều kiện đạt**. Cấp thử, hết hạn và gia hạn cho cùng một tài khoản cho kết quả đúng trên cả giao diện và API. Hai lô xác nhận đồng thời có tổng lượt giữ trong hạn mức. Lô lặp hoặc đối soát một dòng đã hoàn tất chỉ tính một lượt.

## 3. Thanh toán, đối soát và hóa đơn

1. Chọn một cổng cho đợt bán thử và xác minh điều kiện đăng ký thương nhân, phí, lịch đối soát, hoàn tiền và hình thức thử nghiệm. Nếu bán trả trước tại Việt Nam, payOS là ứng viên cho liên kết thanh toán VND. Tài liệu payOS mô tả API tạo link, webhook có chữ ký và hướng dẫn thử trên môi trường thực tế. Nếu sau này cần tự động trừ tiền, MoMo có luồng Subscription và yêu cầu đánh giá trước khi tích hợp. [API payOS](https://payos.vn/docs/api/) · [Môi trường thử payOS](https://payos.vn/docs/moi-truong-test/) · [Thanh toán tự động MoMo](https://developers.momo.vn/v3/vi/docs/payment/guides/aio-tokenization-payment/)
2. Khi người dùng chọn mua, backend tạo đơn với mã duy nhất, ID tài khoản, mã gói, kỳ hạn, giá, tiền tệ và hạn thanh toán. Gửi người dùng sang trang của cổng và hiện trạng thái đơn khi họ quay lại.
3. Cấp quyền sau khi backend xác minh chữ ký, mã đơn, số tiền, tiền tệ và trạng thái với cổng. Lưu sự kiện và thay đổi quyền trong giao dịch có khóa chống xử lý trùng. Trang quay lại chỉ đọc trạng thái đơn. Khi webhook đến muộn, cho người dùng thấy **Đang xác minh** và đối soát lại qua dữ liệu của cổng.
4. Thiết lập quy trình cho đơn đã hủy nhưng có tiền đến, sai số tiền, giao dịch trùng, hoàn tiền và chênh lệch đối soát. Người hỗ trợ tra theo mã đơn, ghi lý do và lịch sử xử lý. Cấp quyền thủ công trong pilot cần ghi người thực hiện, ngày hết hạn và mã giao dịch tham chiếu.
5. Chốt cách phát hành hóa đơn, quy trình nhận thông tin xuất hóa đơn và liên kết với đơn. Tách email xác nhận thanh toán với hóa đơn theo quy trình của đơn vị bán.

**Điều kiện đạt**. Mua thử thanh toán thành công, hủy đơn, sai số tiền, webhook đến trễ hoặc gửi lặp. Một giao dịch hợp lệ cấp đúng một kỳ. Đơn không hợp lệ không cấp quyền. Người vận hành truy được giao dịch để đối soát.

## 4. Trang gói và tài khoản tự phục vụ

1. Tạo trang **Bảng giá** có đối chiếu gói, kỳ hạn, giới hạn, chính sách gia hạn và điều kiện sử dụng. Đặt nút **Xem gói Premium** tại màn hình đánh dấu và lối vào Xuất hàng loạt khi tài khoản thiếu quyền.
2. Thêm mục **Gói của tôi** với gói hiện tại, ngày hết hạn, hạn mức đã dùng và đang giữ, nút mua hoặc gia hạn, và lịch sử đơn hàng.
3. Viết thông báo cho các trạng thái **Đang xác minh**, **Đã thanh toán**, **Hết hạn** và **Đã hoàn tiền**. Chuẩn bị email xác nhận đơn đã trả tiền, nhắc hết hạn và hướng dẫn liên hệ kèm mã đơn.
4. Chuẩn bị một tài liệu giả và một bảng mẫu để người mua thử tạo lô đầu tiên. Đo từ lúc vào bảng giá đến lúc tạo bản sao thành công, gồm cả tỷ lệ bỏ dở khi cấp quyền Google.

**Điều kiện đạt**. Người dùng mới hiểu gói gồm gì, xác minh mình đang mua cho tài khoản nào, thấy ngày hết hạn và tra được đơn mà không cần nhờ hỗ trợ.

## 5. Google OAuth, dữ liệu và pháp lý

1. Kiểm tra miền, OAuth consent, callback, Picker, Docs API và Sheets API ở môi trường sản xuất. Dùng phạm vi `drive.file` theo tệp và thực hiện các bước xác minh Google áp dụng cho cấu hình công khai. Kiểm thử với tài khoản khách độc lập, tệp Sheets chỉ đọc, thư mục có hoặc thiếu quyền ghi và điện thoại thật. [Phạm vi Drive API](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) · [Chính sách OAuth](https://developers.google.com/identity/protocols/oauth2/policies)
2. Rà dữ liệu đang lưu trong PostgreSQL, gồm tài khoản, nháp, dữ liệu nguồn của lô, bản xem trước, lịch sử lưu, token mã hóa và dữ liệu đơn hàng. Chốt thời hạn lưu theo từng loại, quy trình xóa hoặc cung cấp dữ liệu, chính sách sao lưu và cách xử lý khi tài khoản bị xóa nhưng đơn hàng cần lưu theo nghĩa vụ áp dụng.
3. Công bố chính sách riêng tư, điều khoản, chính sách hoàn tiền, thông tin đơn vị bán và kênh khiếu nại. Trước khi mở bán công khai tại Việt Nam, xác nhận với chuyên gia pháp lý và kế toán về chủ thể bán, thủ tục thương mại điện tử áp dụng, bảo vệ dữ liệu, thuế và hóa đơn. [Luật Thương mại điện tử](https://vanban.chinhphu.vn/?docid=216503&pageid=27160) · [Nghị định hướng dẫn thương mại điện tử](https://vanban.chinhphu.vn/?classid=1&docid=218747&orggroupid=2&pageid=27160) · [Bảo vệ dữ liệu cá nhân](https://vanban.chinhphu.vn/?classid=0&docid=216387&pageid=27160) · [Hóa đơn, chứng từ](https://vanban.chinhphu.vn/?classid=1&docid=213179&orggroupid=2&pageid=27160)

**Điều kiện đạt**. Một người dùng ngoài nhóm phát triển đăng nhập, cấp quyền và tạo được bản sao từ dữ liệu giả. Chính sách công bố phản ánh dữ liệu sản phẩm thực sự lưu và quy trình vận hành đã chốt.

## 6. Vận hành, hỗ trợ và mở bán

1. Thiết lập môi trường thử và sản xuất tách riêng, tên miền và HTTPS ổn định, quy trình migration, sao lưu và diễn tập khôi phục PostgreSQL. Lưu thông tin xác thực bên ngoài Git.
2. Giám sát cổng thanh toán, số đơn chờ xác minh, tuổi tác vụ trong hàng đợi, lỗi Google và thời gian tạo tài liệu. Đo tải với lô sát giới hạn và các lô song song trước khi mở rộng. Chuẩn bị cách tạm dừng nhận đơn hoặc nhận lô khi sự cố đang diễn ra.
3. Tạo công cụ vận hành tối thiểu để tra mã đơn, quyền, mức sử dụng và mã lô. Giới hạn quyền quản trị và lưu lịch sử điều chỉnh. Dùng mã hồ sơ để hỗ trợ, tránh đưa nội dung tài liệu thật vào log hoặc phiếu hỗ trợ.
4. Mời một nhóm nhỏ dùng dữ liệu thử và trải nghiệm từ mua gói tới xuất lô đầu tiên. Theo dõi tỷ lệ trả tiền, tỷ lệ dùng được Premium sau khi trả tiền, số dòng xuất mỗi tài khoản, lỗi cần hỗ trợ và nhu cầu gia hạn.
5. Trước khi mở công khai, chạy một giao dịch thật giá trị thấp với tài khoản thử đã được phép, kiểm tra tiền nhận, cấp quyền, xuất tài liệu và đối soát hoặc hoàn tiền theo quy trình đã chốt.

**Điều kiện đạt**. Có kênh hỗ trợ, biết ai xử lý sự cố, có thể tra đơn và lô từ mã tham chiếu, và đã khôi phục thành công một bản sao lưu thử.

## 7. Thứ tự thực hiện

| Mốc | Phần việc | Có thể chuyển mốc khi |
| --- | --- | --- |
| A. Sẵn sàng thử nghiệm | Nghiệm thu Premium trên Google thật. Chốt giả định gói. Bắt đầu đăng ký cổng thanh toán và rà pháp lý song song. | Tài khoản khách thử tạo được mẫu và xuất lô qua Sheets, CSV và bảng web. |
| B. Bán thử có kiểm soát | Thêm quyền có kỳ hạn, cấp quyền có lưu vết và trang Gói của tôi cơ bản. Chạy pilot có người phụ trách đối soát. | Cấp sai hoặc hết hạn có cách xử lý. Khách đã trả tiền dùng được đúng quyền và người vận hành tra được đơn. |
| C. Tự phục vụ và mở công khai | Kết nối cổng, webhook, đối soát, trang giá, checkout, email và quy trình hóa đơn. Hoàn tất yêu cầu pháp lý áp dụng và kiểm tra vận hành. | Giao dịch thật giá trị thấp đi trọn luồng; các ca sai tiền, webhook lặp, mất phản hồi và khôi phục đạt. |
| D. Mở rộng | Quyết định có thêm gia hạn tự động, gói lượt xuất hoặc gói nhóm dựa trên dữ liệu mua và sử dụng. | Có nhu cầu lặp lại được xác nhận và đã chốt quy tắc giá, quyền và vận hành của phần mở rộng. |

Việc cần chốt trước khi triển khai mốc B gồm **chủ thể đứng tên nhận tiền**, **gói và kỳ hạn thử**, **cách tính lượt xuất**, **chính sách gia hạn và hoàn tiền**, và **người phụ trách hỗ trợ đối soát**. Có thể làm trước mô hình quyền có kỳ hạn và nghiệm thu Premium trong khi các quyết định thương mại đang được xác nhận.
