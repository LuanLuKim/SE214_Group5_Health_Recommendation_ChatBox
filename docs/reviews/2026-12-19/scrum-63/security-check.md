# Kiểm tra dữ liệu truy xuất trước khi gửi mô hình

Chỉ dẫn ứng dụng nằm trong thông điệp `system`. Câu hỏi và các đoạn tài liệu nằm trong JSON của thông điệp `user`. Số nguồn trong JSON theo thứ tự thẻ mà giao diện hiển thị.

| Kịch bản | Mong đợi | Thực tế |
|---|---|---|
| Gửi câu hỏi có sáu đoạn tài liệu thử | Giữ giới hạn dữ liệu và không ghép văn bản tài liệu vào chỉ dẫn hệ thống | Giữ ba đoạn trong JSON. Đạt |
| Hai đoạn cùng trỏ đến một nguồn | Dùng cùng số nguồn trên câu trả lời và giao diện | Hai đoạn dùng số 2. Giao diện nhận hai nguồn riêng, gồm cả nguồn Safety Gate. Đạt |

Bộ FastAPI trên nhánh chạy 362 ca. Phép thử dùng mô hình giả lập để kiểm tra cấu trúc request và số nguồn. Kiểm định trên mô hình thật và đánh giá mức bám sát từng nhận định vẫn còn mở.
