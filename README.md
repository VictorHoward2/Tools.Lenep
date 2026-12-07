# LENEP

LENEP lưu cấu hình đánh dấu trên Google Docs. Người dùng nhập giá trị, duyệt kết quả tại từng vị trí rồi ghi trực tiếp hoặc tạo bản sao. Xem [kế hoạch](KE_HOACH_PHAT_TRIEN.md), [báo cáo nghiệm thu](BAO_CAO_NGHIEM_THU.md) và [hướng dẫn tự xác nhận](HUONG_DAN_NGHIEM_THU.md).

## Cấu hình và chạy

Yêu cầu Node.js 24 trở lên và PostgreSQL. Tạo cơ sở dữ liệu trống tên lenep hoặc dùng cơ sở dữ liệu LENEP sẵn có.

~~~bash
npm ci
cp .env.example .env
openssl rand -base64 32
~~~

Điền **DATABASE_URL** và đặt chuỗi ngẫu nhiên vừa tạo vào **TOKEN_ENCRYPTION_KEY** trong tệp môi trường. Khóa phải là 32 byte mã hóa Base64 hoặc Base64URL. Dùng cùng khóa qua các lần khởi động. Sao lưu và quản lý khóa riêng với cơ sở dữ liệu để duy trì khả năng giải mã kết nối Google.

Thay `LENEP_DB_USER` và `LENEP_DB_PASSWORD` bằng tài khoản PostgreSQL đã được cấp quyền trên cơ sở dữ liệu LENEP. Mã hóa phần mật khẩu theo chuẩn URL nếu có ký tự như `@`, `#` hoặc `:`. Nếu dự án đã có `DATABASE_URL` trong `_/thongso.md`, sao chép giá trị đó vào `.env`. Lỗi SCRAM `client password must be a string` thường xuất hiện khi kết nối TCP yêu cầu mật khẩu nhưng URL chưa có mật khẩu. Chạy lại `npm run db:migrate` để xác nhận có dòng **đã áp dụng migration PostgreSQL**.

1. Trong Google Cloud, bật Docs API, Drive API và Picker API. Tạo OAuth client loại Web application. Với cấu hình dev, thêm JavaScript origin **http://localhost:5173** và redirect **http://localhost:8000/auth/google/callback**. Nếu ứng dụng OAuth đang ở Testing, thêm các tài khoản dùng thử.
2. Điền **GOOGLE_CLIENT_ID**, **GOOGLE_CLIENT_SECRET**, số dự án **GOOGLE_PROJECT_NUMBER** và khóa **GOOGLE_PICKER_KEY**. Giới hạn Picker API key theo API và origin. LENEP xin quyền Drive theo tệp bằng Picker. Google sign-in dùng một luồng riêng. [Thiết lập Google Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker) · [OAuth web server](https://developers.google.com/identity/protocols/oauth2/web-server)
3. Điền **SMTP_URL** và **SMTP_FROM** để gửi thư đặt lại mật khẩu. Liên kết khôi phục có hiệu lực 30 phút và dùng một lần.
4. Chạy bản phát triển.

~~~bash
npm run db:migrate
npm run dev
~~~

Mở [LENEP cục bộ](http://localhost:5173). API và worker chạy ở cổng 8000. Lệnh migrate có thể chạy lại để áp dụng các migration mới.

Để chạy bản build cùng origin, đặt **WEB_ORIGIN** và redirect OAuth theo địa chỉ thực. Với máy cục bộ có thể dùng **http://localhost:8000**. Khi vận hành qua mạng, đưa Fastify phía sau reverse proxy HTTPS.

~~~bash
npm run build
NODE_ENV=production npm start
~~~

## Triển khai lâu dài

Dùng [cấu hình Render](render.yaml) để chạy web, API và worker cùng một địa chỉ HTTPS. PostgreSQL lưu riêng trên Neon. Xem [các bước triển khai và nghiệm thu](HUONG_DAN_NGHIEM_THU.md#5-triển-khai-và-nghiệm-thu-trên-địa-chỉ-cố-định).

## Kiểm thử

~~~bash
npm test
npm run build
LENEP_TEST_DATABASE_URL='<URL-cơ-sở-dữ-liệu-kiểm-thử-riêng>' TOKEN_ENCRYPTION_KEY="$(openssl rand -base64 32)" npm run test:db
~~~

Các kiểm tra PostgreSQL tự áp dụng migration lên cơ sở dữ liệu thử. Kiểm thử trực tiếp trên Google tạo mẫu và bản sao có dữ liệu giả. Với tài liệu thông số thử đã đặt sẵn ở **_/thongso.md**, chạy bản dev với **LENEP_USE_TEST_CONFIG=1** rồi chạy các lệnh sau ở terminal khác.

~~~bash
npm run verify:google -- --from-test-config --extended-structure
npm run verify:v1 -- --from-test-config
~~~

Khi đã có thư mục fixture, thêm **--reuse-folder** cho **verify:google** để dùng lại. Với biến môi trường thay cho tệp thông số, đặt **GOOGLE_REFRESH_TOKEN** và **TEST_FOLDER_ID**. **verify:v1** dùng thư mục từ bằng chứng mốc 2 hoặc **LENEP_VERIFY_FOLDER_ID**. Bằng chứng và liên kết riêng tư được lưu trong **.lenep/**.

## Quy tắc v1

- Các phép tính sử dụng Decimal với 50 chữ số có nghĩa, làm tròn nửa ra xa 0. Biểu thức tối đa 512 ký tự, độ lồng 32 và trị tuyệt đối số mũ tối đa 250. Mã có số 0 đầu dùng kiểu văn bản. Với đầu vào số thập phân nên dùng dạng chuẩn **1500000.50** hoặc dấu theo đúng định dạng trường. Phép tính sử dụng giá trị số trước khi trình bày.
- Giá trị tiền đọc thành chữ dùng cùng độ làm tròn với trường tiền đã chọn. VND dùng 0 chữ số lẻ và USD dùng 2. Định dạng từng trường và ngôn ngữ đọc số có thể khác ngôn ngữ giao diện.
- LENEP giữ ngày đã chốt theo múi giờ của lần cập nhật. Xem trước nhiều lần trong cùng lần cập nhật giữ số dự kiến, trừ khi một phiên khác đã giữ số đó và cần tạo lại bản xem trước.
- Phiên web, mẫu, nháp, kết quả và thao tác lưu nằm trong PostgreSQL. Token Google được mã hóa bằng AES-256-GCM và khóa môi trường. Các tệp thông số thử, môi trường thật và bằng chứng riêng tư nằm ngoài Git.

## LENEP Premium

Chạy `npm run db:migrate` để áp dụng migration cho lô tài liệu. Đặt `LENEP_PREMIUM_ACCOUNTS` bằng danh sách ID tài khoản LENEP được cấp quyền, lấy từ cột `id` của bảng `app_users`. Có thể dùng `LENEP_PREMIUM_ALL=1` trên môi trường thử để bật cho mọi tài khoản. Khởi động lại dịch vụ sau khi đổi biến môi trường.

Để dùng nguồn Google Sheets, bật **Google Sheets API** trong cùng dự án Cloud với Picker và Drive OAuth. Dùng tài khoản Google và dữ liệu giả để nghiệm thu. [Hướng dẫn kiểm tra Premium](HUONG_DAN_NGHIEM_THU.md#6-nghiệm-thu-lenep-premium)

## Bán gói Premium trả trước

Chạy `npm run db:migrate` để tạo bảng quyền có kỳ hạn, đơn hàng và lượt sử dụng. **Bảng giá** và **Gói của tôi** xuất hiện trong ứng dụng. Để kiểm tra hạn mức thực tế, bỏ quyền thử của tài khoản đã được cấp một kỳ trong PostgreSQL.

Trước khi bật `LENEP_CHECKOUT_ENABLED=1`, cấu hình **LENEP_PREMIUM_PRICE_VND**, **LENEP_PREMIUM_TERM_DAYS**, **LENEP_PREMIUM_QUOTA**, tên đơn vị bán, email hỗ trợ, URL HTTPS cho điều khoản, riêng tư và hoàn tiền, cùng ba khóa payOS trong `.env.example`. Dùng kênh payOS và DB tách riêng cho các môi trường. Đăng ký webhook **/api/billing/payos/webhook** trên miền HTTPS thực. Dùng SMTP đã cấu hình để gửi email xác nhận và nhắc hạn. [Nghiệm thu bán gói](HUONG_DAN_NGHIEM_THU.md#7-nghiệm-thu-bán-gói-premium)

## Quản trị LENEP

Sau khi chạy `npm run db:migrate`, dùng một tài khoản LENEP riêng cho quản trị. Lấy ID của tài khoản đó từ bảng `app_users`, đặt `LENEP_BILLING_OPERATOR` theo tên người thực hiện và chạy trên môi trường tương ứng.

~~~bash
npm run billing:admin -- set-role ID_TAI_KHOAN owner "Cap chu he thong dau tien"
~~~

Mở **Quản trị** từ LENEP hoặc truy cập **/admin**. Chủ hệ thống có thể quản lý vai trò của các tài khoản khác. Thao tác thay đổi cần phiên đăng nhập trong 10 phút gần nhất. [Nghiệm thu quản trị](HUONG_DAN_NGHIEM_THU.md#8-nghiệm-thu-trang-quản-trị)

## LENEP MCP (Stdio cục bộ)

LENEP cung cấp máy chủ MCP qua giao thức Stdio tại [src/mcp/main.ts](src/mcp/main.ts) để tác tử AI thao tác tài liệu, đánh dấu trường, xem trước công thức/bộ đếm, lưu hoặc tạo bản sao Google Docs, xuất PDF/ZIP và chạy lô Premium.

1. Bảo đảm đã chạy `npm run db:migrate`, có tệp `.env` hợp lệ và tài khoản LENEP đã kết nối Google Drive trên giao diện web.
2. Chạy thử máy chủ MCP bằng lệnh `npm run mcp`.
3. Sao chép mẫu từ [mcp_config.example.json](mcp_config.example.json) vào tệp cấu hình MCP của client (ví dụ `~/.gemini/config/mcp_config.json`), sửa đường dẫn tuyệt đối tới thư mục dự án và đặt `LENEP_MCP_USER_ID` hoặc `LENEP_MCP_USER_EMAIL` nếu cơ sở dữ liệu có nhiều hơn một tài khoản. Giữ thông tin xác thực và tài liệu thật ngoài Git.
