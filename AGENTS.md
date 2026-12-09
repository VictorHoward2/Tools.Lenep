# LENEP

Ở mỗi điểm dừng đã thống nhất, chạy các kiểm tra phù hợp, tạo commit cho phần đã làm, chủ động đẩy lên nhánh Git từ xa đang theo dõi và ghi một hướng dẫn nghiệm thu từng bước cho người dùng. Nêu các kiểm tra còn chờ và cách nhận biết kết quả đúng. Giữ thông tin xác thực và dữ liệu tài liệu thật ngoài Git.

Trước khi xử lý mỗi yêu cầu về LENEP, kiểm tra trạng thái cục bộ và nhánh Git đang theo dõi, rồi lấy bản mới nhất bằng `git pull --ff-only` khi có thể. Repo Git của dự án là `https://github.com/VictorHoward2/Tools.Lenep.git`. Giữ các thay đổi cục bộ nếu chưa có yêu cầu bỏ chúng. Nếu chưa thể đồng bộ, báo rõ lý do cho người dùng.

Sau mỗi lần cập nhật code, chủ động chạy lại web LENEP. Trên máy đang chạy dịch vụ `lenep` bằng PM2, chạy `npm run build`, rồi `pm2 restart lenep` khi build thành công. Kiểm tra `/healthz`, trang chủ và tệp JavaScript mà trang chủ tải trước khi báo hoàn tất. Nếu dùng bản phát triển, chạy lại bằng `npm run dev` và kiểm tra trang web cùng API.

Khi trao đổi với người dùng về LENEP, xưng tớ và gọi người dùng là cậu.
