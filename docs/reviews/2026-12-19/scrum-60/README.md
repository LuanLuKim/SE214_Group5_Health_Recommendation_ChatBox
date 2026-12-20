# Chạy lại hồi quy và rà lỗi tồn đọng

[GitHub #70](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/70) · [SCRUM-60](https://kimluanlu95.atlassian.net/browse/SCRUM-60)

| Kịch bản | Mong đợi | Thực tế | Kết quả |
|---|---|---|---|
| Mở trang đăng nhập và menu ở 360 px | Thấy biểu mẫu email, menu mở đóng được | Các nút chưa cấu hình được ẩn, giao diện không tràn ngang | Đạt trên Edge với phiên giả lập |
| Dùng tài khoản nhân sự mở thẳng trang cá nhân | Trở về đúng không gian, kể cả khi có vai trò USER | 48/48 lượt chuyển đúng trang, 36/36 lượt API đọc hoặc sửa trái quyền bị chặn | Đạt cục bộ |
| Chạy kiểm thử web và backend | Có kết quả từng bộ | Web và hợp đồng đạt 306/306. Backend đạt 673/673 khi lấy lần mới nhất của từng bộ, gồm 80 ca chạy lại | Đạt sau chạy lại |
| Chạy hồi quy trên bản demo cuối | Có biên bản theo commit phát hành | Bản sửa cục bộ chưa triển khai lên demo. Còn chạy toàn bộ backend một lượt trên bản tích hợp, thử OAuth thật và gửi email | Chờ demo |

<img src="images/login-360.png" alt="Đăng nhập bằng email" width="215"> <img src="images/menu-360.png" alt="Menu quản trị" width="215"> <img src="images/redirect-admin-360.png" alt="Quay về trang quản trị" width="215">
