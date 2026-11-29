# LENEP

Bản kiểm chứng cục bộ của mốc 2 cho quy trình đánh dấu và cập nhật Google Docs. Xem [kế hoạch](KE_HOACH_PHAT_TRIEN.md) và [báo cáo mốc 2](BAO_CAO_MOC_2.md).

## Chạy cục bộ

Yêu cầu Node.js 24 trở lên.

```bash
npm ci
npm run dev
```

Mở [LENEP cục bộ](http://localhost:5173). Giao diện chạy cổng 5173, API chạy cổng 8000. Thiết lập OAuth bằng cách sao chép `.env.example` thành `.env` rồi điền giá trị ở máy cục bộ.

- Trong Google Cloud, bật Google Docs API, Drive API và Picker API. Cấu hình OAuth loại Web application với redirect khớp `GOOGLE_REDIRECT_URI`. Thiết lập origin cho Picker và giới hạn API key theo origin. Picker App ID dùng số dự án, đặt tại `GOOGLE_PROJECT_NUMBER`. [Cấu hình Google Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker)
- Sau khi kết nối, dán URL hoặc chọn tệp trong Picker. Bôi đen chữ, nhập tên trường và thêm vị trí. Dùng lại cùng tên để một đầu vào điều khiển nhiều vị trí. Lưu cấu hình, nhập thay đổi, xem trước rồi lưu bản sao. Dùng kết quả làm nguồn để cập nhật lần thứ hai.
- Với cấu hình thử đã chuẩn bị ở `_/thongso.md`, có thể chạy `LENEP_USE_TEST_CONFIG=1 npm run dev` và chọn **Dùng tài khoản thử**. Tùy chọn chỉ dành cho tiến trình cục bộ. Khi thử thao tác lưu, dùng dữ liệu giả và tệp được phép ghi.

## Kiểm thử

```bash
npm test
npm run build
npm run verify:google
```

`verify:google` dùng OAuth của tài khoản thử, tạo fixture và bản sao trên Drive rồi kiểm tra cả hai lần ghi qua API. Dùng `npm run verify:google -- --from-test-config` để đọc thông số thử hiện có trên máy. Thêm `--reuse-folder` để dùng lại thư mục kiểm chứng từ báo cáo lần trước. Mỗi lần chạy tạo một cặp tài liệu mới. Bằng chứng chứa liên kết riêng tư và các giá trị giả, lưu tại `.lenep/google-evidence.json`. Các tệp môi trường thật, thông số thử và dữ liệu cục bộ đều đã được loại khỏi Git qua `.gitignore`.
