# Chốt phần việc đã giao

Bản kiểm tra được ghép cục bộ từ PR #276, ba sửa đổi AI ở PR #278, #279 và #280, cùng bản vá RBAC V028. Dữ liệu cho các lượt chạy là dữ liệu thử. Không nạp hoặc sửa kho dữ liệu demo.

| Người | Việc | Bằng chứng đã có | Việc còn chờ |
|---|---|---|---|
| Luân | SCRUM-48 · M7 | Có bộ test loader và vòng đời CHUNK. [Truy vấn đối chiếu](m7-audit.sql) phân loại các đoạn đủ điều kiện theo quyết định duyệt mới nhất và mã băm văn bản. | Chạy truy vấn bằng kết nối chỉ đọc trên đúng demo. Xác nhận độc lập hoặc duyệt lại những đoạn thiếu bằng chứng phiên bản. |
| Luân | SCRUM-52 · Tích hợp | Bản web đã build. Edge thử đăng nhập, đăng ký, khôi phục và chuyển vai trò ở 360 và 1366 px. 48/48 lượt mở URL cá nhân bằng phiên nhân sự giả lập bị chuyển về đúng trang. | Review các PR, tích hợp V028 và chạy xuyên suốt web → API → AI trên bản demo chốt. |
| Luân | SCRUM-62 · Báo cáo phân tích | Đã đối chiếu lại p90 từ CSV. Báo cáo hiện có ở PR #239. | Bổ sung khảo sát nhu cầu thực tế và biên bản đối chiếu Hello Bacsi còn thiếu. Nhóm duyệt bản cuối. |
| Quỳnh | SCRUM-131 · Nghiệm thu M1 | Có ca kiểm thử vòng đời quy tắc và giữ định hướng Safety Gate khi mô hình lỗi. Bản tích hợp FastAPI chạy 421 ca. | Chạy ca nghiệm thu trên đúng bộ quy tắc đang dùng ở demo. |
| Quỳnh | SCRUM-57 · Chỉ số M-01 đến M-05 | Tách hồi quy từ bộ quy tắc với đánh giá độc lập. | Hai người gán nhãn độc lập, tính M-06 rồi đối chiếu ngưỡng M-01 đến M-05 theo dữ liệu đánh giá đã cố định. |
| Quỳnh | SCRUM-58 · M-09 | [CSV đối chiếu](m09-doi-chieu.csv) khớp p90 của 3b063d62. UC-02 đạt 1,351 giây với 19/20 lượt có kết quả, UC-10 đạt 0,251 giây và UC-06 đạt 7,105 giây. | Đo trên bản chốt nếu cần so với kết quả mới. M-08 theo SCRUM-176. |
| Giang | SCRUM-29 và SCRUM-132 · Kiểm định và M2 | [Đối chiếu mẫu cũ](m4-doi-chieu-mau.csv) thấy 4 mã trích dẫn có nguồn tương ứng. Bộ mẫu có 7 tình huống, gồm 2 câu ngoài phạm vi. | Chuyên gia kiểm tra từng nhận định và lưu quyết định trên bản demo. Cần kết quả thao tác từ soạn đến công bố. |
| Giang | SCRUM-63 · Báo cáo kiểm thử | Có biên bản theo từng PR, bảng p90 và kết quả tích hợp mới. | Chốt bảng M-01 đến M-12 theo nguồn gốc từng số liệu. Đánh dấu các chỉ số chưa đo. |
| Thành | SCRUM-60 và SCRUM-134 · Hồi quy và M4 | Bản ghép ba thay đổi AI ở PR #278 đến #280 đi qua 421 ca FastAPI. Bản web build được với V028. | Chạy chat và lịch sử qua mô hình thật trên bản demo chốt. Tổng hợp các lỗi còn lại và ghi mức ảnh hưởng. |

## Hạn chế cần giữ trong báo cáo

- Trên bản ghép, 141 ca Java chọn lọc với PostgreSQL nhúng, 421 ca FastAPI, 299 ca web và 7 ca hợp đồng API đạt. Chưa chạy toàn bộ Maven trên bản ghép.
- 421 ca FastAPI là phép thử tự động trên dữ liệu thử, không dùng để kết luận thẩm định lâm sàng hoặc SUS. Có một cảnh báo deprecation từ Starlette/AnyIO.
- Vite cảnh báo bundle JavaScript sau thu gọn vượt 500 kB. Bản build vẫn hoàn tất.
- GitHub cần review trước khi merge. Các mã ứng dụng trong bản kiểm tra cục bộ chưa tương ứng với một SHA phát hành duy nhất.

## Ảnh Edge từ bản ghép

![Chuyển hướng khỏi không gian cá nhân ở 360 px](redirect-admin-360.png)

![Chuyển không gian nhân sự ở 1366 px](switch-1366.png)
