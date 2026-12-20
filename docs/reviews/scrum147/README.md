# Mở trang chủ dành cho khách và thống nhất điều hướng

Ngày 20/12/2026 · [#304](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/304) · [SCRUM-147](https://kimluanlu95.atlassian.net/browse/SCRUM-147)

Mã giao diện cùng commit với biên bản này trên nền `cfa01f87`. Edge 159, Windows, Playwright, Vite và Spring Boot chạy cục bộ với dữ liệu mock. Các ca khách dùng API cục bộ. Ba ca chuyển vai trò giả lập phản hồi API phiên với tên Demo. Chưa thử OAuth thật hay gửi câu hỏi tới mô hình.

| Thao tác | Mong đợi | Kết quả thực tế | Đánh giá |
|---|---|---|---|
| Mở trang gốc và liên kết sai khi chưa đăng nhập | Xem trang chủ công khai | Cả hai hiện nội dung chăm sóc sức khỏe và các lối truy cập nhanh | Đạt |
| Mở thư viện và cơ sở y tế, bấm Trang chủ ở từng trang | Quay về trang khách | Cả hai trở về màn hình ban đầu ở 1366 và 360 px | Đạt |
| Từ trang chủ, chọn trò chuyện rồi bấm logo ở trang đăng nhập | Yêu cầu đăng nhập, logo dẫn về trang khách | Hiện ô email tại `#login?next=chat`, về trang khách khi bấm logo | Đạt |
| Mở mục kiến thức từ menu và quay lại qua logo | Dùng được cả menu hẹp | Truy cập thành công ở 1366 và 360 px | Đạt |
| Mở `#overview` rồi bấm Vào ứng dụng | Còn trang kỹ thuật riêng | Có danh sách module và trở về trang khách | Đạt |
| Mở trang gốc với phiên USER, USER + ADMIN và USER + CONTENT_EXPERT | Vào đúng khu vực | Địa chỉ lần lượt là `#home`, `#admin` và `#expert` | Đạt |
| Đo chiều rộng trang chủ ở 320, 360, 768, 912 và 1366 px | Không cuộn ngang | Chiều rộng nội dung bằng chiều rộng cửa sổ ở cả năm cỡ | Đạt |

[Trang chủ 1366 px](home-1366.png) · [Trang chủ 360 px](home-360.png)

![Trang chủ trên máy tính](home-1366.png)

<img src="home-360.png" width="310" alt="Trang chủ trên màn hình hẹp">
