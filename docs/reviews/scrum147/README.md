# Mở trang chủ dành cho khách và thống nhất điều hướng

Ngày 20/12/2026 · [#304](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/304) · [SCRUM-147](https://kimluanlu95.atlassian.net/browse/SCRUM-147)

Mã giao diện cùng commit với biên bản này trên nền `cfa01f87`, #307 tại `668fa804` và #294 tại `2df1663`. Edge 159, Windows, Playwright, Vite và Spring Boot chạy cục bộ với dữ liệu mock. Các ca khách dùng API cục bộ. Các ca chuyển vai trò và lỗi 503 giả lập phản hồi API phiên với tên Demo. Để thử đăng ký, giả lập thêm CSRF và làm mới phiên do API mock trả 404 cho CSRF. Chưa gửi biểu mẫu đăng ký, chưa thử OAuth thật hay gửi câu hỏi tới mô hình.

| Thao tác | Mong đợi | Kết quả thực tế | Đánh giá |
|---|---|---|---|
| Mở trang gốc và liên kết sai khi chưa đăng nhập | Xem trang chủ công khai | Cả hai hiện nội dung chăm sóc sức khỏe và các lối truy cập nhanh | Đạt |
| Mở thư viện và cơ sở y tế, bấm Trang chủ ở từng trang | Quay về trang khách | Cả hai trở về màn hình ban đầu ở 1366 và 360 px | Đạt |
| Từ trang chủ, chọn trò chuyện rồi bấm logo ở trang đăng nhập | Yêu cầu đăng nhập, logo dẫn về trang khách | Hiện ô email tại `#login?next=chat`, về trang khách khi bấm logo | Đạt |
| Mở mục kiến thức từ menu và quay lại qua logo | Dùng được cả menu hẹp | Truy cập thành công ở 1366 và 360 px | Đạt |
| Mở liên kết cũ `#overview` | Trở về trang chủ công khai | Trang khách hiển thị ở cả 1366 và 360 px. Trên cửa sổ hẹp, menu đầu trang mở được Kiến thức và logo dẫn về Trang chủ | Đạt |
| Mở trang gốc với phiên USER, USER + ADMIN và USER + CONTENT_EXPERT | Vào đúng khu vực | Địa chỉ lần lượt là `#home`, `#admin` và `#expert` | Đạt |
| Từ Đọc kiến thức với USER + ADMIN ở 360 px, mở `#admin` khi API phiên trả 503 rồi bấm Thử lại sau khi khôi phục API | Ẩn Trò chuyện, chờ xác thực trước khi vào quản trị | Không có liên kết chat trong thanh điều hướng. Trang hiện nút Thử lại và vào đúng khu vực sau khi xác minh được phiên | Đạt |
| Mở đăng ký trên 360 và 1366 px với phiên và làm mới phiên trả 401, sau đó lỗi 503 rồi thử lại bằng USER | Khách xem biểu mẫu, khi chưa xác minh được phiên phải chờ, USER về trang chủ | Hiện ô tên, ẩn khi lỗi, bấm Thử lại thành công và chuyển về `#home` | Đạt |
| Dùng USER + ADMIN và USER + CONTENT_EXPERT mở trực tiếp đăng ký, sức khỏe, chat và lối sống trên 360 và 1366 px | Chuyển theo vai trò | Cả bốn đường dẫn dẫn về quản trị hoặc chuyên gia tương ứng | Đạt |
| Rê chuột và dùng phím Tab trên thanh bên | Tên mục hiện cạnh biểu tượng | Hiện tên Trò chuyện khi rê chuột và Trang chủ khi dùng Tab ở 1366 px | Đạt |
| Thu cửa sổ xuống 360 px và đóng menu bằng Escape hoặc nhấn bên ngoài | Đóng menu mà không đổi trang | Cả hai thao tác đều đóng menu. Không có thanh dưới cố định | Đạt |
| Mở ở 981 × 360, thu còn 980 px, mở menu rồi kéo rộng trở lại | Trở về thanh bên và xóa trạng thái mở menu | Hiện nhãn khi rê chuột và trạng thái mở trở về false | Đạt |
| Đo chiều rộng trang chủ ở 320, 360, 768, 912, 1024, 1100 và 1366 px | Không cuộn ngang | Chiều rộng nội dung không vượt chiều rộng hiển thị ở cả bảy cỡ | Đạt |

[Trang chủ 1366 px](home-1366.png) · [Trang chủ 360 px](home-360.png)

![Trang chủ trên máy tính](home-1366.png)

<img src="home-360.png" width="310" alt="Trang chủ trên màn hình hẹp">
