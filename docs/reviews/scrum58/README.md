# M-09 · Độ trễ trên demo ngày 15/12/2026

[SCRUM-58](https://kimluanlu95.atlassian.net/browse/SCRUM-58) · [#68](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/68) · [64 bản ghi gồm 3 lượt làm nóng, 60 lượt chính và 1 lượt chạy lại](m09.csv)

| Kịch bản | Hợp lệ / thử | Lỗi | Trung vị (ms) | p90 (ms) | Lớn nhất (ms) | Vượt ngưỡng trong mẫu hợp lệ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| UC-10 · Mở bài | 20/20 | 0 | 204,377 | 250,655 | 378,697 | 0 |
| UC-02 · Đăng nhập | 19/20 | 1 | 1.018,057 | 1.350,629 | 1.626,383 | 0 |
| UC-06 · Chữ đầu tiên | 20/20 | 0 | 6.009,445 | 7.104,589 | 7.753,024 | 0 |

**Cả ba p90 đạt ngưỡng** trên các lượt hoàn tất đúng luồng. Ngưỡng thao tác là 3.000 ms, chữ đầu tiên là 10.000 ms. Không có lượt hợp lệ nào vượt ngưỡng. UC-02 còn một lượt không hoàn tất, nên chưa thể kết luận tất cả yêu cầu đáp ứng SRS theo [A5](../../requirements/PROJECT_CONTEXT.md).

- UC-02 lượt 5 hiện thông báo quá nhiều yêu cầu. Trang chủ không xuất hiện trong 8 giây theo dõi. Ghi một lỗi, bỏ trống thời điểm thành công và độ trễ. Từ lượt 6, nghỉ thêm 4 giây giữa các lần đăng nhập. Lượt chạy lại riêng đạt 756,595 ms, không thay cho lượt 5.
- UC-06 có 20 phản hồi hiển thị nội dung, không thấy dự phòng hoặc hết thời gian. 16 lượt ghi được SSE `COMPLETED`, mỗi lượt có 2 nguồn và `safety=UNAVAILABLE`. Ở lượt 3, 4, 14 và 20, công cụ đọc vị trí chữ đúng lúc giao diện đổi phần tử. Đã kiểm tra thủ công bản ghi hình gốc, xác nhận cả bốn hiển thị nội dung và nguồn. Không gán trạng thái SSE cho bốn lượt thiếu dữ liệu này.
- Cả ba lượt làm nóng được ghi riêng. Không gộp kết quả UC-10 ngày 13/12 trên máy khác. Phần SUS M-08 do [#238](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/238) theo dõi.

## Điều kiện đo

Bảo Quỳnh · 18:20–18:28 UTC+7. Web Vite, backend Spring Boot và FastAPI từ [main 3b063d62](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/commit/3b063d621f9ded4c3e70c8d8ddade203131fb694), JDK 21, Python 3.12. PostgreSQL 17.12 của se214demo, schema V026. Windows 11 build 26300, AMD Ryzen 5 7535HS, Edge 159.0.4402.55 headless, vùng nhìn 1366 × 850. Tắt cache HTTP, không giả lập độ trễ. Trình duyệt, Java, AI và cổng mô hình liên lạc qua loopback. LLM bật, dùng cx/gpt-6-luna qua cổng cục bộ. Thời gian chờ mô hình được tính trong độ trễ chat. Không giả lập API hay SSE.

Đợt này dùng máy phát triển với tác vụ kiểm thử chạy nền trong một phần đợt đo. Kết quả mô tả cấu hình trên. Không dùng làm cam kết cho máy chủ công khai.

## Cách lấy mốc

Dùng Playwright điều khiển Edge, bật Performance trace với `devtools.timeline` và ảnh chụp. Mốc đầu là `EventDispatch` loại `click`. Chọn ảnh đầu tiên có chữ ở vùng đích, đối chiếu với khung hình ổn định của chính lượt đó. Kiểm tra cả ảnh liền trước cho 20 lượt chat. Tính mili giây từ hiệu hai mốc đơn điệu trong trace, chia 1.000. Giờ địa phương trong CSV làm tròn tới mili giây. Các phiên chat dùng chung mốc đồng hồ của trang đầu đợt. Chỉ lưu ảnh đã cắt bỏ thông tin tài khoản.

1. UC-10 mở “An toàn thực phẩm ở Việt Nam” từ cùng danh sách công khai. Đích là tiêu đề thật và dòng nội dung đầu tiên.
2. UC-02 mở ngữ cảnh Edge mới chưa đăng nhập, dùng cùng tài khoản USER demo. Từ nút đăng nhập tới tiêu đề trang chủ và liên kết trò chuyện dùng được.
3. UC-06 mở phiên chat mới cho mỗi lượt. Gửi “Cho tôi biết các nguyên tắc an toàn thực phẩm ở Việt Nam theo tài liệu của WHO.” Chọn ký tự nội dung đầu tiên trong bong bóng trợ lý, bỏ qua thông báo chờ, tiêu đề, header HTTP và sự kiện SSE đầu tiên.

Trong mỗi UC, chọn dòng `phase=sample` và `status=OK`. Sắp tăng dần theo `latency_ms`, lấy phần tử thứ `ceil(0,90 × n)` từ 1. Với 19 hoặc 20 mẫu, lấy vị trí 18. Trung vị của số mẫu chẵn là trung bình hai giá trị giữa.

## Khung hình kết quả lượt 1

| [UC-10](uc10.png) | [UC-02](uc02.png) | [UC-06](uc06.png) |
| --- | --- | --- |
| ![Tiêu đề và bài viết](uc10.png) | ![Trang chủ và liên kết chat](uc02.png) | ![Chữ đầu trong bong bóng trợ lý](uc06.png) |

## Ghi nhận cho [#63](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/63)

Câu tra cứu không có dấu hiệu M1. FastAPI ghi 21 yêu cầu `/v1/chat/answer` trả 200 kể cả làm nóng, 0 yêu cầu `/v1/safety/evaluate` trong lần chạy này. Trước và sau đo, PostgreSQL có 12 quy tắc nghiệp vụ PENDING_REVIEW, 0 hoạt động. Độ trễ chat không xác nhận đã đánh giá rủi ro. Còn chờ #267, #268 và duyệt độc lập UC-17 để thử lại đúng phiên bản quy tắc.
