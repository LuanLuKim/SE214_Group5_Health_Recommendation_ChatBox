# Sơ đồ hệ thống SE214

Bộ 73 sơ đồ theo mã nguồn cục bộ trên nền `6aa20dc`, có thay đổi phân quyền V028 và chặn đăng ký khi đã đăng nhập. Mô hình gồm bốn tác nhân độc lập Guest, User, Content Expert và Admin. Chỉ sơ đồ tổng thể 19 use case dùng khung nét đứt M01–M06. Mã module tương ứng M1–M6 trong mã nguồn dự án.

- [Sơ đồ tổng thể](uc_diagram/UC-ALL.svg) đặt phần kiểm duyệt chung trong M02. M01 xử lý quy tắc cảnh báo qua cùng hàng đợi. Bước đánh giá an toàn được gọi bên trong luồng chat.
- [Quyền mặc định](uc_diagram/UC-RBAC.svg) dựa trên [phân quyền API](../../backend/src/main/shared/web/SpringSecurityConfiguration.java), [V028](../../database/migrations/V028__separate_admin_content_permissions.sql) và [điều hướng web](../../apps/web/src/routes.ts). Tài khoản nhân sự có thêm USER vẫn không vào khu vực sức khỏe cá nhân.
- [Đăng ký](sequence_diagram/UC-01.svg) yêu cầu phiên khách. [Kiểm tra phiên](../../backend/src/main/accounts/auth/RegistrationSessionGuard.java) áp dụng cho đăng ký email, gửi lại mã, xác minh và yêu cầu OAuth kèm đồng ý đăng ký. Các hình tuần tự thể hiện một kịch bản tiêu biểu.

| Thư mục | Loại sơ đồ | Số hình |
|---|---|---:|
| [`architecture_diagram/`](architecture_diagram/) | Kiến trúc và triển khai | 5 |
| [`uc_diagram/`](uc_diagram/) | Use case | 9 |
| [`activity_diagram/`](activity_diagram/) | Lưu đồ hoạt động | 19 |
| [`sequence_diagram/`](sequence_diagram/) | Sơ đồ tuần tự | 19 |
| [`class_diagram/`](class_diagram/) | Sơ đồ lớp | 10 |
| [`erd_diagram/`](erd_diagram/) | Sơ đồ thực thể và quan hệ | 9 |
| [`state_diagram/`](state_diagram/) | Sơ đồ trạng thái | 2 |

## Sơ đồ tổng thể

![19 use case theo bốn vai trò](uc_diagram/UC-ALL.svg)

[Kiến trúc](architecture_diagram/HT-02.svg) · [Lớp nghiệp vụ](class_diagram/CL-CORE.svg) · [Lớp dữ liệu](class_diagram/CL-00.svg) · [ERD tổng thể](erd_diagram/ER-00.svg)

## Kiến trúc và triển khai

| Nhóm | Mã | Nội dung |
|---|---|---|
| Hệ thống | HT-01 | [Bối cảnh hệ thống Trợ lý Sức khỏe AI](architecture_diagram/HT-01.svg) |
| Hệ thống | HT-02 | [Kiến trúc hệ thống Trợ lý Sức khỏe AI](architecture_diagram/HT-02.svg) |
| Hệ thống | HT-03 | [Triển khai Docker trên máy thử nghiệm](architecture_diagram/HT-03.svg) |
| Hệ thống | HT-04 | [Từ nội dung nguồn đến câu trả lời có dẫn chứng](architecture_diagram/HT-04.svg) |
| Hệ thống | HT-05 | [Kiến trúc thành phần của backend](architecture_diagram/HT-05.svg) |

## Use case

| Nhóm | Mã | Nội dung |
|---|---|---|
| Use case | UC-00 | [Use case overview by role](uc_diagram/UC-00.svg) |
| Use case | UC-RBAC | [Role permissions](uc_diagram/UC-RBAC.svg) |
| Use case | UC-01-02-03-18 | [Registration, authentication and access control](uc_diagram/UC-01-02-03-18.svg) |
| Use case | UC-04-05-19 | [Personal health and system statistics](uc_diagram/UC-04-05-19.svg) |
| Use case | UC-06-07-08-09 | [Chat, safety assessment and feedback](uc_diagram/UC-06-07-08-09.svg) |
| Use case | UC-10-11 | [Public search](uc_diagram/UC-10-11.svg) |
| Use case | UC-12-13-14 | [Lifestyle plans and reminders](uc_diagram/UC-12-13-14.svg) |
| Use case | UC-15-16-17 | [Content management and approval](uc_diagram/UC-15-16-17.svg) |
| Tổng thể | UC-ALL | [All 19 use cases by role](uc_diagram/UC-ALL.svg) |

## Lưu đồ hoạt động

| Nhóm | Mã | Nội dung |
|---|---|---|
| Lưu đồ | UC-01 | [Register an account](activity_diagram/UC-01.svg) |
| Lưu đồ | UC-02 | [Log in and log out](activity_diagram/UC-02.svg) |
| Lưu đồ | UC-03 | [Manage personal account](activity_diagram/UC-03.svg) |
| Lưu đồ | UC-04 | [Manage health profile](activity_diagram/UC-04.svg) |
| Lưu đồ | UC-05 | [Log and track health metrics](activity_diagram/UC-05.svg) |
| Lưu đồ | UC-06 | [Chat with the AI assistant](activity_diagram/UC-06.svg) |
| Lưu đồ | UC-07 | [Assess care urgency](activity_diagram/UC-07.svg) |
| Lưu đồ | UC-08 | [Rate a response](activity_diagram/UC-08.svg) |
| Lưu đồ | UC-09 | [Manage chat history](activity_diagram/UC-09.svg) |
| Lưu đồ | UC-10 | [Browse health articles](activity_diagram/UC-10.svg) |
| Lưu đồ | UC-11 | [Find healthcare facilities](activity_diagram/UC-11.svg) |
| Lưu đồ | UC-12 | [Choose a lifestyle plan](activity_diagram/UC-12.svg) |
| Lưu đồ | UC-13 | [Track habits](activity_diagram/UC-13.svg) |
| Lưu đồ | UC-14 | [Set reminders](activity_diagram/UC-14.svg) |
| Lưu đồ | UC-15 | [Manage articles and plan templates](activity_diagram/UC-15.svg) |
| Lưu đồ | UC-16 | [Manage safety rules](activity_diagram/UC-16.svg) |
| Lưu đồ | UC-17 | [Review and approve content](activity_diagram/UC-17.svg) |
| Lưu đồ | UC-18 | [Manage users and roles](activity_diagram/UC-18.svg) |
| Lưu đồ | UC-19 | [View system statistics](activity_diagram/UC-19.svg) |

## Sơ đồ tuần tự

| Nhóm | Mã | Nội dung |
|---|---|---|
| Tuần tự | UC-01 | [Register an account](sequence_diagram/UC-01.svg) |
| Tuần tự | UC-02 | [Log in and log out](sequence_diagram/UC-02.svg) |
| Tuần tự | UC-03 | [Manage personal account](sequence_diagram/UC-03.svg) |
| Tuần tự | UC-04 | [Manage health profile](sequence_diagram/UC-04.svg) |
| Tuần tự | UC-05 | [Log and track health metrics](sequence_diagram/UC-05.svg) |
| Tuần tự | UC-06 | [Chat with the AI assistant](sequence_diagram/UC-06.svg) |
| Tuần tự | UC-07 | [Assess care urgency](sequence_diagram/UC-07.svg) |
| Tuần tự | UC-08 | [Rate a response](sequence_diagram/UC-08.svg) |
| Tuần tự | UC-09 | [Manage chat history](sequence_diagram/UC-09.svg) |
| Tuần tự | UC-10 | [Browse health articles](sequence_diagram/UC-10.svg) |
| Tuần tự | UC-11 | [Find healthcare facilities](sequence_diagram/UC-11.svg) |
| Tuần tự | UC-12 | [Choose a lifestyle plan](sequence_diagram/UC-12.svg) |
| Tuần tự | UC-13 | [Track habits](sequence_diagram/UC-13.svg) |
| Tuần tự | UC-14 | [Set reminders](sequence_diagram/UC-14.svg) |
| Tuần tự | UC-15 | [Manage articles and plan templates](sequence_diagram/UC-15.svg) |
| Tuần tự | UC-16 | [Manage safety rules](sequence_diagram/UC-16.svg) |
| Tuần tự | UC-17 | [Review and approve content](sequence_diagram/UC-17.svg) |
| Tuần tự | UC-18 | [Manage users and roles](sequence_diagram/UC-18.svg) |
| Tuần tự | UC-19 | [View system statistics](sequence_diagram/UC-19.svg) |

## Sơ đồ lớp

| Nhóm | Mã | Nội dung |
|---|---|---|
| Lớp | CL-01 | [M1 · Đánh giá và quản lý quy tắc](class_diagram/CL-01.svg) |
| Lớp | CL-02 | [M2 · Tra cứu tri thức và quản lý bản nháp](class_diagram/CL-02.svg) |
| Lớp | CL-03 | [M2 · Phê duyệt và kiểm định đầu ra](class_diagram/CL-03.svg) |
| Lớp | CL-04 | [M3 · Hồ sơ sức khỏe và chỉ số](class_diagram/CL-04.svg) |
| Lớp | CL-05 | [M4 · Quản lý hội thoại và lịch sử](class_diagram/CL-05.svg) |
| Lớp | CL-06 | [M5 · Phiên đăng nhập và phân quyền](class_diagram/CL-06.svg) |
| Lớp | CL-07 | [M6 · Lộ trình và lời nhắc](class_diagram/CL-07.svg) |
| Lớp | CL-08 | [M3 và M6 · Thống kê và tiến độ](class_diagram/CL-08.svg) |
| Tổng thể | CL-00 | [Sơ đồ lớp dữ liệu tổng thể](class_diagram/CL-00.svg) |
| Tổng thể | CL-CORE | [Sơ đồ lớp nghiệp vụ liên mô-đun](class_diagram/CL-CORE.svg) |

## Sơ đồ thực thể và quan hệ

| Nhóm | Mã | Nội dung |
|---|---|---|
| Dữ liệu | ER-01 | [Tài khoản, vai trò và quyền](erd_diagram/ER-01.svg) |
| Dữ liệu | ER-02 | [Phiên, xác thực và đồng ý](erd_diagram/ER-02.svg) |
| Dữ liệu | ER-03 | [Hồ sơ, chỉ số và xác minh tài khoản](erd_diagram/ER-03.svg) |
| Dữ liệu | ER-04 | [Lịch sử, chỉ số ngày và phản hồi](erd_diagram/ER-04.svg) |
| Dữ liệu | ER-05 | [Kho tri thức và lịch sử duyệt](erd_diagram/ER-05.svg) |
| Dữ liệu | ER-06 | [Quy tắc và các đối tượng cần duyệt](erd_diagram/ER-06.svg) |
| Dữ liệu | ER-07 | [Mẫu kế hoạch, tiến độ và lịch nhắc](erd_diagram/ER-07.svg) |
| Dữ liệu | ER-08 | [Hoàn thành hoạt động và gửi nhắc](erd_diagram/ER-08.svg) |
| Tổng thể | ER-00 | [Sơ đồ thực thể và quan hệ tổng thể](erd_diagram/ER-00.svg) |

## Sơ đồ trạng thái

| Nhóm | Mã | Nội dung |
|---|---|---|
| Trạng thái | TT-01 | [Vòng đời một quy tắc cảnh báo](state_diagram/TT-01.svg) |
| Trạng thái | TT-02 | [Trạng thái kết thúc lượt chat trên FastAPI](state_diagram/TT-02.svg) |
