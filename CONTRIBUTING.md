# Phân công và ghi nhận đóng góp của Nhóm 5

Nhóm dùng bảng này để tổng hợp phần việc cho báo cáo SE214. Mỗi dòng cho biết phạm vi phụ trách. Khi ghi kết quả, đối chiếu với người thực hiện trên issue, commit và minh chứng kiểm thử của đúng phiên bản.

## Phân công theo mô-đun

| Mô-đun                | Phụ trách       | Phạm vi báo cáo                                                                                                 |
| --------------------- | --------------- | --------------------------------------------------------------------------------------------------------------- |
| M1 · Safety Gate      | Bảo Quỳnh       | UC-07, UC-16 và phần duyệt đầu vào của UC-17. Đánh giá theo quy tắc, soạn và kiểm duyệt quy tắc cảnh báo.       |
| M2 · Tri thức         | Trường Giang    | UC-10, UC-11, UC-15, UC-17. Tra cứu bài viết và cơ sở y tế, quản lý nội dung, hàng đợi duyệt chung và phản hồi. |
| M3 · Sức khỏe         | Vũ Quang Dũng   | UC-04, UC-05, UC-19. Hồ sơ, chỉ số, biểu đồ và thống kê hệ thống.                                               |
| M4 · Hội thoại        | Đặng Việt Thành | UC-06, UC-08, UC-09. Điều phối hội thoại, lịch sử và ghi nhận phản hồi.                                         |
| M5 · Tài khoản        | Võ Ngọc Tài     | UC-01, UC-02, UC-03, UC-18. Xác thực, phiên đăng nhập, đồng ý xử lý dữ liệu và phân quyền.                      |
| M6 · Lối sống         | Lữ Kim Luân     | UC-12, UC-13, UC-14. Lộ trình, hoạt động, chuỗi ngày và nhắc nhở.                                               |
| M7 · Chuẩn bị dữ liệu | Lữ Kim Luân     | Thu thập, chuẩn hóa, chia đoạn và nhập kho bằng công cụ Python chạy ngoài ứng dụng.                             |

UC-17 được tính một lần trong 19 ca sử dụng. M1 và M2 cùng tham gia ở các bước khác nhau. M7 chuẩn bị dữ liệu cho M2 và M4. Xem [bản đồ mô-đun](docs/MODULES.md) và [phân công kỹ thuật](docs/TECH_STACK.md) để tra cứu thư mục và tài khoản GitHub.

## Cách tổng hợp báo cáo

- Ghi mã Jira, số GitHub issue, người thực hiện và kết quả cụ thể. Với việc chung như giao diện, tích hợp, sơ đồ hoặc kiểm thử, nêu rõ phần đóng góp của từng người.
- Dẫn tới PR hoặc commit có thay đổi và [biên bản kiểm thử](docs/reviews/). Ghi phiên bản, môi trường, dữ liệu mô phỏng, số ca đạt trên tổng số ca và phần còn chưa kiểm tra.
- Tách số đo theo từng đợt. Ghi rõ nguồn nhãn và người đánh giá khi báo cáo chất lượng trả lời. Chỉ tính SUS từ phiếu thử thực tế.
- Tra cứu trạng thái tích hợp trên GitHub và tiến độ trên Jira. Cấu hình GitHub của kho quyết định điều kiện hợp nhất nhánh.

## Duyệt PR bằng token GitHub

Chủ tài khoản có thể ủy quyền dùng token của mình để nhận xét hoặc phê duyệt PR của thành viên khác. Trước khi gửi, xác minh tài khoản, quyền trên kho, tác giả, commit mới nhất và kết quả CI. Đọc các thay đổi, kiểm tra phần liên quan và ghi ngắn gọn phạm vi đã kiểm tra. Khi dùng công cụ tự động, nêu rõ điều đó trong nhận xét.

GitHub ghi nhận người duyệt theo tài khoản sở hữu token. Không dùng tài khoản khác để tự duyệt thay đổi của mình. Không ghi giá trị token vào tài liệu, URL, mã nguồn hoặc nhật ký.

## Tài liệu tham chiếu

[Hướng dẫn chạy dự án](README.md) · [Thiết lập môi trường](docs/SETUP.md) · [Kế hoạch kiểm thử](docs/testing/KE_HOACH_KIEM_THU.md)

Dùng dữ liệu giả lập cho ví dụ và ảnh minh họa. Giữ tệp `.env`, khóa truy cập, dữ liệu cá nhân và bản sao cơ sở dữ liệu ngoài kho mã.
