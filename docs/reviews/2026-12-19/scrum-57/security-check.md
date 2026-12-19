# Giữ định hướng Safety Gate khi chat trả lời

Khi Safety Gate trả mức khám sớm hoặc khám thông thường, máy chủ ghi định hướng đó ở đầu câu trả lời. Nếu phải từ chối hoặc mô hình gặp lỗi, thông báo vẫn giữ đúng mức đã đánh giá.

| Kịch bản | Mong đợi | Thực tế |
|---|---|---|
| Mô hình trả nội dung hợp lệ hoặc nội dung trống | Hiện định hướng trước nội dung | Đạt cả hai mức trong bốn lượt thử |
| Mô hình báo lỗi hoặc lỗi ngoài dự kiến | Thông báo vẫn nêu hướng xử lý | Đạt cả hai mức trong bốn lượt thử |

Bộ FastAPI trên nhánh chạy 370 ca bằng dữ liệu giả lập, không gọi mô hình thật. Chưa có kết quả M-01, M-02 hoặc M-06 từ bộ nhãn độc lập.
