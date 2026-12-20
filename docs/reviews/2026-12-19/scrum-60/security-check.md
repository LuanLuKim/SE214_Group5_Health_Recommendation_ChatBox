# Kiểm tra trích dẫn trước khi hiển thị câu trả lời

Máy chủ kiểm tra các số trích dẫn dạng `[n]` trước khi gửi câu trả lời ra giao diện. Nếu số đó không có trong danh sách nguồn, máy chủ dùng câu trả lời dự phòng sẵn có.

| Kịch bản | Mong đợi | Thực tế |
|---|---|---|
| Câu trả lời trích dẫn nguồn hợp lệ | Giữ nguyên nội dung đã qua kiểm tra | Đạt |
| Trích dẫn số ngoài phạm vi hoặc khi danh sách nguồn rỗng | Không phát nội dung có trích dẫn sai | Đạt cả năm ca bổ sung |

Bộ FastAPI trên nhánh chạy 367 ca. Kiểm tra số trích dẫn xác nhận nguồn có tồn tại trong danh sách. Độ trung thực của từng nhận định và hồi quy trình duyệt trên staging chưa được đo trong lượt này.
