# Kiểm tra đăng nhập và phân quyền

19/12/2026 · Edge 159 · 1366 × 768 và 360 × 800. Bản sửa cục bộ, phiên đăng nhập giả lập. Kiểm tra API riêng bằng Spring Boot và PostgreSQL nhúng.

## Đăng nhập và đăng ký

[#65](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/65) · [SCRUM-135](https://kimluanlu95.atlassian.net/browse/SCRUM-135)

| Kịch bản | Mong đợi | Thực tế | Kết quả |
|---|---|---|---|
| Mở đăng nhập khi chưa cấu hình Google và Facebook | Chỉ hiện cách đăng nhập dùng được | Hiện biểu mẫu email, ẩn hai nút chưa cấu hình | Đạt |
| Để trống rồi bấm Đăng nhập | Chặn gửi | Trình duyệt yêu cầu nhập dữ liệu | Đạt |
| Nhập mật khẩu thử, bấm biểu tượng mắt hai lần | Hiện rồi ẩn mật khẩu | Ô nhập đổi từ mật khẩu sang văn bản rồi trở về mật khẩu | Đạt |
| Bấm Quên mật khẩu, quay lại rồi chọn Đăng ký ngay | Mở đúng từng trang | Hiện ô nhận mã qua email và trang tạo tài khoản | Đạt |

<img src="images/login-360.png" alt="Đăng nhập bằng email" width="215"> <img src="images/recover-360.png" alt="Đặt lại mật khẩu" width="215"> <img src="images/register-360.png" alt="Tạo tài khoản" width="215">

## Chuyển vai trò

[#65](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/65) · [SCRUM-55](https://kimluanlu95.atlassian.net/browse/SCRUM-55)

| Kịch bản | Mong đợi | Thực tế | Kết quả |
|---|---|---|---|
| Mở và đóng menu ở 360 px | Đọc được mục điều hướng, trang không tràn ngang | Menu mở và đóng được, trang rộng 360 px | Đạt |
| Dùng tài khoản có cả hai vai trò, chuyển từ Quản trị sang Chuyên gia rồi quay lại | Chuyển đúng trang, không có lối vào trang cá nhân của người dùng | Mở đúng hai trang, vẫn có mục quản lý tài khoản | Đạt |

<img src="images/menu-360.png" alt="Menu điều hướng" width="215"> <img src="images/switch-360.png" alt="Chọn vai trò" width="215"> <img src="images/expert-360.png" alt="Trang chuyên gia" width="215">

## Chặn truy cập chức năng cá nhân

[#66](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/66) · [SCRUM-56](https://kimluanlu95.atlassian.net/browse/SCRUM-56)

| Kịch bản | Mong đợi | Thực tế | Kết quả |
|---|---|---|---|
| Mở trực tiếp `#home`, `#health`, `#chat`, `#lifestyle` bằng tài khoản nhân sự | Trở về trang theo vai trò, kể cả khi có thêm USER | 48/48 lượt chuyển đúng trang ở hai kích thước | Đạt |
| Dùng 6 tổ hợp vai trò nhân sự gọi API lịch sử chat, hồ sơ, chỉ số, lộ trình, nhắc nhở | Từ chối đọc dữ liệu cá nhân | 30/30 lượt trả 403 và `ACCESS_DENIED` | Đạt |
| Gửi yêu cầu sửa hồ sơ bằng các tài khoản trên | Từ chối ghi | Cả 6 lượt trả 403, chiều cao mẫu vẫn là 170 cm | Đạt |

Sau khi mở `#chat` với quyền USER kèm ADMIN hoặc CONTENT_EXPERT, trình duyệt lần lượt về trang Quản trị và Chuyên gia.

<img src="images/redirect-admin-360.png" alt="Trang quản trị sau chuyển hướng" width="215"> <img src="images/redirect-expert-360.png" alt="Trang chuyên gia sau chuyển hướng" width="215">

<details><summary>Giao diện quản trị trên máy tính</summary>

![Giao diện quản trị ở 1366 × 768](images/admin-1366.png)

</details>

[Ca kiểm thử API](../../../tests/backend/java/health/HealthProfileApiTest.java) · [Ca kiểm thử điều hướng](../../../tests/apps/web/routes.test.ts)

Chưa kiểm tra gửi email thật, OAuth thật hoặc toàn bộ tiêu chí M-10 và M-11.
