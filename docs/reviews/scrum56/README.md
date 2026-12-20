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

## Kiểm tra lại để chốt SCRUM-56

Ngày 20/12/2026, ZAP 2.17.1 phân tích thụ động tám yêu cầu GET trên `se214check310`. Giao diện dùng `index-Cggesj4U.js`, backend và AI được gắn từ `.data/demo310`. Đây là cấu hình demo cục bộ đã chạy lượt E2E trong [biên bản SCRUM-29](../scrum29/e2e-20-12.md). [Phạm vi quét thụ động](https://www.zaproxy.org/docs/desktop/start/features/pscan/).

| Kịch bản | Mong đợi | Kết quả thực tế | Trạng thái |
|---|---|---|---|
| Phân tích tiêu đề và cookie từ tám yêu cầu đọc | 0 cảnh báo High | 0 High. Có 1 loại Medium về CSP. Có 2 loại Low về cookie và tiêu đề Server, cùng 2 loại Info. | Đạt ngưỡng High trong mẫu |
| Chốt cách tính M-11 | Xác định ngữ cảnh nào được gửi và dữ liệu nào bị cấm | Chỉ gửi ngữ cảnh sức khỏe tối thiểu sau khi người dùng đồng ý. Cấm gửi định danh và ghi nội dung sức khỏe vào log. | Đã chốt tiêu chí A3 |
| Kiểm soát dữ liệu từ biểu mẫu chat | Chỉ chuyển mã dữ kiện có trong danh mục, cùng mã yêu cầu không liên kết với phiên hội thoại | Hồi quy Java trên bản vá đạt 101/101, gồm loại mã ngoài danh mục ở cả hai kênh AI, giữ mã hợp lệ, dùng mã yêu cầu riêng, che email và số điện thoại trong mẫu, giữ mã lỗi thay cho nội dung exception trong log và 752/752 quyết định của bộ lọc phân quyền. | Đạt trong kiểm thử cục bộ với dữ liệu giả |

Kiểm tra cho phép mô tả mức bảo vệ quan sát được. Chưa xác nhận mọi định danh người dùng có thể tự nhập trong văn bản tự do. Điểm M-11 cần kiểm tra lần lượt payload tại backend, dịch vụ AI và nhà cung cấp mô hình, cùng log trên bản nghiệm thu.

Chạy từ gốc repo với JDK 21 và Maven đã có trên PATH.

```powershell
mvn -f backend/pom.xml "-Dtest=RoutePolicyTest,BackendAuditRound1Test,AgentCheckApiTest,FeedbackApiTest,ReviewApiTest" test
```
