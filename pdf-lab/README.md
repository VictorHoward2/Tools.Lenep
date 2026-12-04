# Thử sửa PDF trên máy

## Chuẩn bị

Từ thư mục gốc LENEP, dùng Node.js 24+, Python 3.11+ và môi trường ảo.

```sh
python3 -m venv .lenep/pdf-venv
.lenep/pdf-venv/bin/python -m pip install -r pdf-lab/requirements.txt
.lenep/pdf-venv/bin/python -m unittest discover -s pdf-lab
```

Trên Windows dùng `.lenep/pdf-venv/Scripts/python.exe`. Công cụ tìm DejaVu Sans trên Linux và Arial trên macOS/Windows. Có thể đặt biến môi trường `LENEP_PDF_FONT` trỏ tới font TTF hỗ trợ tiếng Việt.

Bộ thử sinh phiếu hai trang dạng chữ, scan và scan có OCR ẩn. Kết quả đúng khi mã thay được trích xuất, ảnh scan đã xóa điểm ảnh cũ, vùng ngoài khung và trang hai trùng bản gốc. Có thêm ca xoay 90°, tràn khung và nhập tên tiếng Việt.
