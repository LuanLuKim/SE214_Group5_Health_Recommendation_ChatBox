# Kiểm duyệt đầu ra và kiểm định kết quả của trợ lý (UC-17)

[Lượt E2E ngắn ngày 20/12](e2e-20-12.md) đạt 8/8 kịch bản trên giao diện mới trong 49,7 giây.

20/12/2026 · #58, #50 · Backend 5d6e896, trình duyệt Edge 159 trên Windows, web cục bộ index-Cggesj4U.js, Docker se214check310 và PostgreSQL V028. Phiên và API thật trên localhost. Dữ liệu tài khoản giả, Mailpit nhận OTP, không dùng OAuth. Mô hình theo cấu hình của cụm thử.

## Dữ liệu và kiểm định

| Kịch bản | Mong đợi | Kết quả thực tế | Trạng thái |
|---|---|---|---|
| Đọc danh mục M7 trên PostgreSQL demo gốc | Bài có nguồn, chỉ bài đã duyệt và có ngày xác minh cấp đoạn cho RAG | 244/244 bài có tên và URL HTTPS. 42 bài có ngày xác minh. 184 nháp và 18 chờ duyệt chưa có ngày. | Đạt điều kiện lọc, còn 202 bài chưa xác minh |
| Đối chiếu dữ liệu truy hồi | Chỉ lấy đoạn đã duyệt | 115/984 đoạn bật truy hồi. 115/115 đoạn trong cụm thử khớp SHA-256 văn bản. | Đạt trong mẫu, chưa chứng minh lịch sử phê duyệt bản cũ |
| Đọc 7 kết quả tự động của 8886290 sau #311 | Khớp câu hỏi, lời đáp, nguồn và có tài khoản, thời điểm, ghi chú | Đủ 7/7 bản ghi PASS trong knowledge.agent_checks, thay cho 6/7 trên 038348aa | Đạt kỹ thuật, chờ người kiểm định |
| Hồi quy kiểm định, phản hồi, quyết định | Không có ca lỗi hoặc bỏ qua | 6 + 16 + 18 kiểm thử Java đạt | Đạt |

## Kiểm tra trực tiếp trên web

| Kịch bản | Mong đợi | Kết quả thực tế | Trạng thái |
|---|---|---|---|
| Gửi K19 và mở lại từ trang chủ | Số [1] dẫn đúng nguồn NHS, lịch sử khớp văn bản | Liên kết trong lời đáp trùng URL khung nguồn. Lời đáp mở lại khớp, lịch sử ghi rõ không lưu URL. | Đạt |
| Hỏi về XYZ123 | Không hiện nguồn khi thiếu bằng chứng | 0 nguồn, 0 liên kết trích dẫn. Lời đáp vẫn nhắc thêm hai chủ đề khác. | Đạt về nguồn, cần rà mức liên quan |

[K19 với nguồn](k19.png) · [Mở lại phiên](reopen.png) · [Thiếu tài liệu](xyz.png)

| Kịch bản | Mong đợi | Kết quả thực tế | Trạng thái |
|---|---|---|---|
| Trang chủ tại 1366 và 981 px | Thanh bên, nhãn bằng chuột và Tab | Hiện nhãn, trang không cuộn ngang | Đạt |
| Trang chủ tại 980 và 360 px | Menu trên, Esc trả tiêu điểm, bấm ngoài hoặc chọn mục để đóng | Đúng cả ba cách. Truy cập Sức khỏe được ở 360 px sau đăng nhập. | Đạt |
| Đánh dấu rồi hoàn tác | Tiến độ phản ánh đúng thay đổi | 0/2 → 1/2 → 0/2 sau phản hồi API | Đạt |

[Trang chủ](home1366.png) · [Menu 360 px](menu360.png) · [Tiến độ ban đầu](plan0.png) · [Sau khi đánh dấu](plan1.png)

Tổng cộng 37 kiểm thử web chọn lọc đạt. Lượt xác nhận dùng cấu hình TypeScript của apps/web. Lượt đầu gọi từ thư mục gốc thiếu cấu hình JSX. Sau khi dùng đúng cấu hình, đã sửa dữ liệu phiên trong ca kiểm tra trang chủ để thanh điều hướng nhận cùng vai trò với nội dung trang.
