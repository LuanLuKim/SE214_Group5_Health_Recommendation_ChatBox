# Kiểm thử bảo mật và quyền riêng tư (M-10, M-11)

20/12/2026 · #66 · SCRUM-56. Mã ứng dụng 5d6e896, bổ sung [RoutePolicyTest](../../../tests/backend/java/system/RoutePolicyTest.java) cục bộ. Windows, JDK 21, Maven 3.9.9, PostgreSQL tạm V028. Dữ liệu giả. Các phép đo có đơn vị khác nhau, không cộng thành một tỉ lệ chung.

| Kịch bản | Mong đợi | Kết quả thực tế | Trạng thái |
|---|---|---|---|
| Kiểm tra 94 cặp phương thức và đường dẫn do Spring MVC đăng ký dưới /api/v1/ | Khách và 7 tổ hợp vai trò đi đúng nhánh cho phép, 401 hoặc 403 | 94 × 8 = 752/752 khớp. Bộ lọc đọc quyền trong DB. Điểm cuối giả trả 204 khi qua được bộ lọc. | Đạt ở lớp phân quyền |
| Lượt hồi quy nghiệp vụ và UC-17 | Không có ca lỗi hoặc bỏ qua | 13 ca BackendAuditRound1Test, 6 AgentCheckApiTest, 16 FeedbackApiTest, 18 ReviewApiTest và 1 RoutePolicyTest đều đạt | Đạt 54/54 |
| Kiểm tra qua HTTP trên Docker ở 038348aa | 4 vai trò nhận đúng mã trên 13 API đọc | 52/52 khớp | Đạt trong mẫu |
| Nhật ký se214check310 sau sửa trích dẫn | Không khớp câu thử, đầu câu trả lời, email thử hoặc bí mật cấu hình | 0/25 dấu hiệu trong 1.003 dòng. Web 681, backend 51, DB 64, AI 198, thống kê 5, Mailpit 4. Không lưu nội dung log. | Đạt trong mẫu |
| ZAP thụ động | Không có cảnh báo High | [Lượt cũ](../scrum52/localhost-2026-12-19-rank/Bao-mat/zap.csv) trên 174eddfb không có High. Chưa có báo cáo cùng bản mới. | Chưa kiểm tra lại |
| Dữ liệu chuyển đến AI | Đối chiếu định danh và ngữ cảnh sức khỏe trên các kênh theo A3 | Kiểm tra chuỗi mẫu không phát hiện được mọi biến thể hay xác nhận tải gửi bên ngoài | Chưa kết luận M-11 |

Mặt nạ vai trò dùng bit 1 cho USER, 2 cho CONTENT_EXPERT, 4 cho ADMIN. Chỉ USER riêng lẻ vào khu vực cá nhân. Quyền quản trị và duyệt nội dung độc lập. Kiểm tra này không thay thế kiểm tra quyền sở hữu từng đối tượng trong nghiệp vụ.

Chạy từ gốc repo với JDK 21 và Maven đã có trên PATH.

```powershell
mvn -f backend/pom.xml "-Dtest=RoutePolicyTest,BackendAuditRound1Test,AgentCheckApiTest,FeedbackApiTest,ReviewApiTest" test
```
