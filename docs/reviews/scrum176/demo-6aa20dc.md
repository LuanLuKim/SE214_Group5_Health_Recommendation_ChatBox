# Biên bản chạy kỹ thuật ngày 18/12/2026

Nhóm 5 triển khai [main 6aa20dc](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/commit/6aa20dc46ce46a8f409454dd20233e5fb4a1be37) trên môi trường demo cục bộ sau [#272](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/272) và [#273](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/273). Mục tiêu là kiểm tra luồng trò chuyện, hàng chờ kiểm duyệt và điều kiện chạy [khảo sát](README.md). Không có người tham gia khảo sát trong lần chạy này.

## Phiên bản và điều kiện

- Dùng mã nguồn từ Git, đóng gói backend bằng Maven, chạy kiểm tra và build web. Có 298 kiểm thử web và 7 kiểm thử hợp đồng đạt. Gói JS có cảnh báo kích thước trên 500 KiB.
- Chạy web preview, backend, AI và thống kê với PostgreSQL demo hiện có. Dùng mô hình qua cổng cục bộ. Đối chiếu JAR, mã xử lý ngữ cảnh, từ điển và cấu hình sự kiện an toàn giữa bản build và dịch vụ đang chạy. Giữ nguyên kho dữ liệu và hàng chờ duyệt.
- [Kiểm thử trước khi hợp nhất](../scrum52/review-2026-12-18.md) có 252 lượt HTTP/SSE và 32 lượt trên Edge ở môi trường tạm. Các số này tách riêng với lần chạy dưới đây.

## Trò chuyện và kiểm duyệt

| Kiểm tra | Kết quả trên demo |
| --- | --- |
| Gửi cùng câu hỏi về an toàn thực phẩm qua Edge có đăng nhập, ba lần | Cả ba hoàn tất với trạng thái COMPLETED. Độ dài lần lượt 97, 105 và 84 từ. Mỗi lần có hai nguồn trên giao diện khớp sự kiện SSE, chỉ số trích dẫn hợp lệ và dòng khuyến cáo. |
| Trạng thái Safety Gate | UNAVAILABLE ở 3/3 lượt. Cả 38 quy tắc đều PENDING_REVIEW, chưa có quy tắc hoạt động. Chưa thể kết luận M-01 hoặc M-02. |
| Đọc hàng chờ bằng quyền chuyên gia | Có 38 cặp mã và phiên bản khác nhau. Chi tiết khớp danh sách và cả bảy trường đối chiếu với danh mục. Dấu kiểm tra dữ liệu quy tắc và số sự kiện duyệt (1.163) giữ nguyên trước và sau. |
| Kiểm tra quyền | Tài khoản người dùng và quản trị nhận HTTP 403 khi đọc hàng chờ chuyên gia. Người dùng cũng nhận 403 với thống kê quản trị. Đây là ba ca của M-10. |

Cần người có chuyên môn đánh giá độc lập từng phiên bản và kết quả agent tại UC-17. Sau khi có quyết định, xác minh lại tập quy tắc đang hoạt động, chạy lại trường hợp đính chính và đối chứng rồi đo trên bộ ca có nhãn độc lập. Ba lần lặp một câu chưa đo chất lượng truy hồi hay độ chính xác y khoa.

## Điều kiện cho buổi SUS

| UC | Thao tác kiểm tra qua API | Quan sát |
| --- | --- | --- |
| 12 | Dùng hồ sơ giả với mục tiêu ngủ, xem trước và áp dụng mẫu | Có một mẫu phù hợp và áp dụng được. |
| 13 | Đánh dấu hoạt động rồi bỏ đánh dấu | Tiến độ trở về ban đầu. |
| 14 | Tạo nhắc email thứ Hai và thứ Tư lúc 19 giờ, sửa thành 19 giờ 15, tắt rồi dọn lời nhắc thử | Lưu được lịch và trạng thái. Chưa thử giao thư. |
| 19 | Đọc thống kê quản trị từ 12 đến 18/12/2026 | Tổng 33 lượt khớp tổng bảy ngày tại thời điểm kiểm tra. Tính lại ở buổi thật. |

Tài khoản thử đã khóa sau khi kiểm tra. Không dùng thời gian phản hồi API làm thời gian hoàn thành của người thử. Cần chạy kịch bản qua giao diện với người điều phối, ghi thời lượng và điều chỉnh trước P01. M-08 còn 0/5 phiếu được ghi nhận trong bộ bàn giao.
