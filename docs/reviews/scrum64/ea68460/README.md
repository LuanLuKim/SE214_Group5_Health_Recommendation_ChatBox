# Sơ đồ và kết quả đối chiếu 19 use case

Ngày 18/12/2026 · SE214 nhóm 5 · SCRUM-64, SCRUM-52, SCRUM-63 · [Bản thử ea68460](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/tree/ea684603bf8a9cca7148a0ad1ed68aae58c4706b) của [PR #276](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/276).

Bộ 73 hình SVG ghi nhận thiết kế tại phiên bản thử. Các hình này không đổi yêu cầu, mã hay hành vi.

- [UC-ALL · All 19 use cases by role](../../../diagrams/uc_diagram/UC-ALL.svg) mô tả Guest (R-01), User (R-02), Content Expert (R-03) và Admin (R-04). User là tác nhân chung cho các chức năng cá nhân. Việc khái quát hóa tác nhân chỉ biểu diễn hành vi dùng chung. Các quyền chuyên biệt được phân theo vai trò. Hình chi tiết bao gồm các dịch vụ bên ngoài khi có liên quan.
- [CL-CORE · Lớp nghiệp vụ liên mô-đun](../../../diagrams/class_diagram/CL-CORE.svg) gồm 16 lớp và giao diện tiêu biểu thuộc 6 mô-đun Java. Các quan hệ được đối chiếu với khai báo trong mã nguồn.
- [CL-00 · Sơ đồ lớp dữ liệu tổng thể](../../../diagrams/class_diagram/CL-00.svg) ánh xạ 30 bảng thành lớp dữ liệu, đủ 248 trường và 29 quan hệ. Mỗi trường ghi kiểu PostgreSQL. [0..1] sau kiểu nghĩa là có thể rỗng. Các lớp Java và một số thao tác tiêu biểu ở CL-01 đến CL-08.
- [ER-00 · Toàn bộ cơ sở dữ liệu](../../../diagrams/erd_diagram/ER-00.svg) dùng Crow’s Foot. NN chỉ trường bắt buộc. Đường nối trên hai bản tổng thể chỉ biểu diễn FK vật lý. Tham chiếu bằng loại và mã đối tượng được chú thích ở ER-06.
- [HT-02 · Kiến trúc hệ thống](../../../diagrams/architecture_diagram/HT-02.svg) cùng [HT-05 · Thành phần backend](../../../diagrams/architecture_diagram/HT-05.svg) và [HT-03 · Triển khai thử](../../../diagrams/architecture_diagram/HT-03.svg). Kịch bản tuần tự minh họa luồng tiêu biểu và có lược bớt thông điệp trung gian.

Quy ước tham khảo [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1), [C4](https://c4model.com/diagrams/container), [ISO 5807](https://www.iso.org/standard/11955.html) và [Crow’s Foot](https://support.microsoft.com/en-us/visio/create-a-diagram-with-crow-s-foot-database-notation).

![Bốn tác nhân và phạm vi tương tác](../../../diagrams/uc_diagram/UC-00.svg)

## Kết quả chạy tại máy phát triển

- [9 nhóm kiểm thử](ket-qua.csv) có 1.785 ca đạt, 0 thất bại và 0 bỏ qua. Lần đầu bộ chuẩn hóa đạt 31 ca, bỏ qua 2 ca do bản sao thiếu dữ liệu. Lần chạy lại bằng dữ liệu trích xuất ở thư mục gốc đạt [33/33 ca](normalize.csv) với mã kiểm thử, công cụ và cấu hình trùng ea68460. Tổng chỉ tính lượt cuối. Trong đó [Maven verify](java.csv) đạt 682 ca. Build web đạt, Vite cảnh báo một số tệp JS lớn hơn 500 kB.
- [4 bộ E2E](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/tree/ea684603bf8a9cca7148a0ad1ed68aae58c4706b/tests/browser/chat) đạt. Phạm vi gồm hội thoại, vòng đời quy tắc, 8 kiểm định agent giả và phản hồi cùng lịch sử. Bộ hội thoại có 266 lượt HTTP/SSE gồm [180 đối chiếu](replay.csv), [38 tình huống](draft.csv), [48 lượt đính chính](corrections-sse.csv). 42 lượt trình duyệt gồm [24 tắt LLM](ui.csv), [5 nhiều bước](multiturn.csv) và [13 đính chính](correction.csv).
- [14 nhóm kiểm tra Nginx](smoke.json) đạt trên cụm Docker riêng gồm web, backend, AI, stats, PostgreSQL 17 và Mailpit. Stats dùng image 6aa20dc có mã services/stats trùng phiên bản thử. Cụm này tắt LLM, dùng dữ liệu giả và nhận OTP cục bộ. 38 quy tắc gốc vẫn chờ duyệt. Dữ liệu thử cho vòng đời và đánh giá dùng bản sao hoặc bản ghi tạm.
- Các lượt E2E và kiểm tra Nginx được thống kê riêng. Chưa kiểm tra chuyển email thật, OAuth hay chất lượng mô hình trực tuyến. Các kết quả không xác nhận nghiệm thu đủ 19 UC, xác nhận y khoa hoặc điểm SUS.

## Tra cứu sơ đồ

[Mục lục 73 sơ đồ theo từng loại](../../../diagrams/README.md).

## Phạm vi kiểm tra theo UC

| Mã | Chức năng | Cách kiểm tra | Quan sát |
| --- | --- | --- | --- |
| UC-01 | Register an account | Nginx | Đăng ký, lấy OTP trong Mailpit và xác minh tài khoản. |
| UC-02 | Log in and log out | Nginx · Edge | Đăng nhập bằng email và đăng xuất qua API. Đã mở giao diện ba vai trò đăng nhập. Chưa thử OAuth. |
| UC-03 | Manage personal account | Nginx | Đọc tài khoản hiện tại. Chưa chạy xóa tài khoản qua giao diện. |
| UC-04 | Manage health profile | Nginx · Edge | Lưu hồ sơ và mở lại giao diện bằng tài khoản mẫu. |
| UC-05 | Log and track health metrics | Nginx · Edge | Ghi chỉ số, đọc thống kê tuần và chụp biểu đồ với 7 ngày dữ liệu giả. |
| UC-06 | Chat with the AI assistant | E2E · Edge | Gửi câu hỏi qua SSE, theo dõi các nhánh trả lời, làm rõ và dừng sinh. |
| UC-07 | Assess care urgency | E2E · API | Đối chiếu khi quy tắc chờ duyệt và khi dùng bản sao trong cơ sở dữ liệu tạm. |
| UC-08 | Rate a response | E2E | Gửi phản hồi bật hoặc tắt chia sẻ và kiểm tra lọc nội dung. |
| UC-09 | Manage chat history | E2E | Kiểm tra quyền sở hữu, thứ tự lịch sử và xóa phiên. |
| UC-10 | Browse health articles | Nginx · Edge | Guest mở danh sách bài viết đã công bố. |
| UC-11 | Find healthcare facilities | Nginx · Edge | Guest mở danh sách cơ sở y tế mẫu. |
| UC-12 | Choose a lifestyle plan | Nginx | Đọc mẫu cho mục tiêu ngủ, chọn mẫu và kiểm tra kế hoạch đã lưu. |
| UC-13 | Track habits | Nginx · Edge | Đánh dấu và hoàn tác, đối chiếu tiến độ trước và sau. |
| UC-14 | Set reminders | Nginx | Tạo, sửa giờ và xóa lịch ở trạng thái tắt. Chưa kiểm tra gửi thư theo giờ. |
| UC-15 | Manage articles and plan templates | Nginx · Edge | Content Expert mở danh sách nội dung soạn. Chưa thử trọn vòng biên tập và công bố bài. |
| UC-16 | Manage safety rules | E2E · Nginx | Đọc danh mục và thử tạo, kiểm tra, sửa, gửi lại quy tắc giả. |
| UC-17 | Review and approve content | E2E · Nginx | Thử trả lại, chặn phiên bản cũ và duyệt một quy tắc thử. Vai trò sai nhận 403. |
| UC-18 | Manage users and roles | Nginx | Admin xem danh sách tài khoản. User nhận 403. Chưa đổi vai trò qua giao diện. |
| UC-19 | View system statistics | Nginx · Edge | Đối chiếu tổng lượt chat với 7 ngày bằng API, chặn người dùng thường và mở trang thống kê quản trị. |
