# Báo cáo kết quả kiểm thử M-01 đến M-12

[GitHub #72](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/72) · [SCRUM-63](https://kimluanlu95.atlassian.net/browse/SCRUM-63)

| Kịch bản | Mong đợi | Thực tế | Kết quả |
|---|---|---|---|
| Đo p90 từ lúc bấm đến khi nội dung xuất hiện trên demo `3b063d62` | Mở bài và đăng nhập ≤ 3 giây, chữ đầu tiên trong chat ≤ 10 giây | 0,251 giây, 1,351 giây và 7,105 giây. Một lượt đăng nhập hết thời gian được ghi riêng | M-09 đạt trên lượt hợp lệ |
| Chạy kiểm thử kỹ thuật trên `ea68460` | Ghi số ca theo từng bộ và cấu hình | 1.785 ca tự động đạt. Thống kê riêng 4/4 bộ E2E và 14/14 nhóm kiểm tra Nginx | Đạt trong môi trường thử |
| Tổng hợp các chỉ số còn lại | Có bằng chứng theo phạm vi SRS | M-01 đến M-07 chưa đo đủ, M-08 chờ 5 phiếu SUS thật, M-10 đến M-12 còn thiếu ma trận hoặc số liệu | Chưa đủ báo cáo nghiệm thu |

[Phép đo M-09](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/270) · [Bảng kết quả kiểm thử tích hợp](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/05772df5/docs/reviews/scrum64/ea68460/ket-qua.csv)

![Đo thời gian đến chữ đầu tiên trong chat](images/uc06.png)
