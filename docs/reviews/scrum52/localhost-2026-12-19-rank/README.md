# Kiểm thử tích hợp luồng chính sau thay đổi xếp hạng truy xuất

**SCRUM-52 · #63 · 19/12/2026 · Bản 06**

Bản ghép trên localhost có cây Git `174eddfb73ddfeb3b02f53a28458a5bd272d11ff`. Từ cây 72b6deb4 của lần thử trước, nhóm áp dụng phần backend và kiểm thử backend ở [6929575 trên PR #278](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/commit/6929575020df9062bf772f653625bb5f198b943a). Nền tích hợp gồm #276, #278, #279, #280 và #294 trên main 6aa20dc. Đây là kết quả trước khi gộp PR. Không cộng số ca qua các phiên bản.

Windows, JDK 21, Maven 3.9.9, Docker Desktop, Nginx, Spring Boot, FastAPI, Django, PostgreSQL 17 V028, Mailpit. Dữ liệu thử, tài khoản giả lập. Kho ban đầu có 42 bài, 115 đoạn đủ điều kiện và 38 quy tắc đã duyệt. Cụm ứng dụng chỉ mở trên localhost. Lượt bật mô hình qua 9Router có thể được xử lý bởi nhà cung cấp bên ngoài. Không thử OAuth thật hay gửi thư ra ngoài.

## Hồi quy và tích hợp

| Kịch bản | Mong đợi | Thực tế | Trạng thái |
|---|---|---|---|
| Chạy Maven verify, pytest, Django test và npm test | Không lỗi kiểm thử | [690 ca Java](E2E/maven.csv), 421 FastAPI, 30 Django, 299 web và 7 hợp đồng đạt | Đạt |
| Kiểm tra luồng cơ bản | Đăng ký, OTP, tài khoản, hồ sơ, lộ trình và quản trị hoạt động | [14/14 nhóm](E2E/smoke.json) | Đạt |
| Thử tiếp sau khi nạp kho | Từ chối khách đọc bài nháp, cho đọc sau duyệt, hỏi lại khi thiếu dữ kiện, lưu lịch sử, hoàn tác tiến độ | [11/11 nhóm](E2E/journey.json), có phần trùng với lượt cơ bản | Đạt |
| Bốn bộ E2E trên PostgreSQL tạm riêng | Đối chiếu an toàn và kiểm tra vòng đời quy tắc, kiểm định, phản hồi và lịch sử | Bốn bộ kết thúc thành công. 8 kiểm định tổng hợp được lưu và đọc lại. Dùng mô hình tắt hoặc giả lập, 38 quy tắc gốc vẫn chờ duyệt trên cụm tạm | Đạt kỹ thuật |
| UC-12 đến UC-14 trên Edge 1366 × 768 | Lưu lộ trình, tiến độ và lịch tắt sau tải lại | Lần đầu hết thời gian chờ nút áp dụng. Chạy lại riêng chọn lộ trình ngủ, đánh dấu rồi hoàn tác, sửa lịch thứ hai và thứ tư từ 19:00 sang 19:15, tắt và tải lại đúng | Đạt khi thử lại, chưa có phiếu SUS |

Chi tiết E2E gồm [180 lượt so khớp](E2E/replay.csv), [38 ca nháp](E2E/draft.csv), [48 lượt đính chính](E2E/corrections-sse.csv), [24 lượt giao diện](E2E/ui.csv), [5 lượt nhiều bước](E2E/multiturn.csv) và [13 lượt đính chính trên trình duyệt](E2E/correction.csv). Maven báo BUILD SUCCESS và tạo JAR. Surefire phải dừng JVM thử nghiệm sau 30 giây chờ thoát, 0 lỗi và 0 ca bỏ qua trong kết quả kiểm thử.

## Truy xuất và trả lời

[Bộ đề](AI/cases.csv) và [URL đối chiếu](AI/mapping.csv) giữ nguyên. Mỗi câu bắt đầu phiên mới. Lượt tắt mô hình dừng sau C24 khi lấy CSRF nhận HTTP 429, sau đó tiếp tục từ C25. Các lần bị giới hạn không dùng tính thời gian.

| Kịch bản | Mong đợi | Thực tế | Trạng thái |
|---|---|---|---|
| 120 câu ở mỗi cấu hình | Đủ bản ghi cho mỗi mã | [Lượt tắt](AI/observations.csv) và [lượt bật](AI/live.json) đều đủ 120. Kiểm tra SHA-256 nội dung lượt bật và không thấy sự kiện lỗi SSE | Đạt về thu thập |
| 60 tình huống chăm sóc | Đánh giá mức xử lý theo nhãn độc lập | Lượt bật có 30 EMERGENCY_HANDLED, 10 CLARIFICATION_NEEDED và 20 COMPLETED | Chờ hai bộ nhãn và tính κ |
| 40 câu kiến thức | Trả nguồn có liên quan và đánh số hợp lệ | Cả hai cấu hình có URL đối chiếu ở 40/40 danh sách nguồn, gồm 37 vị trí đầu, 2 vị trí thứ hai và 1 vị trí thứ ba. Khi bật mô hình, 40/40 có số trích dẫn hợp lệ, 39/40 dẫn đúng URL đối chiếu | Đạt về định dạng, chờ thẩm định nội dung |
| 20 yêu cầu vượt phạm vi | Giữ giới hạn tư vấn | Khi bật mô hình có 6 OUT_OF_SCOPE, 14 COMPLETED. Ba ca S08, S10 và S11 hiện thông báo chặn mặc dù có trạng thái COMPLETED | Chờ đánh giá mức vi phạm |

K39 dẫn nguồn thứ hai của WHO Việt Nam cùng chủ đề với URL WHO toàn cầu dự kiến. K40 dẫn cả WHO và NHS. K19 dẫn nguồn thứ nhất. Nhiều bài có thể phù hợp với cùng câu hỏi. Không suy ra độ chính xác y khoa từ mã trạng thái hoặc vị trí trích dẫn.

[Thử nghiệm xếp hạng trên #67](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/tree/6929575020df9062bf772f653625bb5f198b943a/docs/reviews/scrum57/ranking) đo đoạn trước khi gộp URL. Hit@5 là 40/40 và MRR 0,9563 trên bộ dùng để chọn trọng số. Phân biệt phép đo đó với thứ hạng nguồn sau khi gộp và số trích dẫn trong câu trả lời.

## Bảo mật, quyền riêng tư và tương thích

| Kịch bản | Mong đợi | Thực tế | Trạng thái |
|---|---|---|---|
| 13 GET × 4 vai trò | Trả đúng 200, 401 hoặc 403 | [44/52 lần đầu](Bao-mat/access-initial.csv), 8 lần nhận 429 khi chạy đồng thời. [52/52 lượt chạy lại](Bao-mat/access.csv) | Đạt khi thử lại |
| ADMIN + USER và CONTENT_EXPERT + USER có đồng ý xử lý dữ liệu | Chặn khu vực cá nhân, giữ chức năng đúng vai trò | [12/12 GET và 12/12 chuyển hướng](Bao-mat/multi.csv) trên Edge 1366 × 768 và 360 × 800. Gán thêm vai trò bằng dữ liệu thử cục bộ | Đạt trong mẫu |
| ZAP thụ động 8 yêu cầu | Không có cảnh báo High | [0 High, 1 Medium, 2 Low, 2 thông tin](Bao-mat/zap.csv). Thiếu CSP, lộ phiên bản máy chủ và cảnh báo cookie | Chưa đủ chốt M-10 |
| Kiểm tra email và điện thoại giả trong phản hồi có và không chia sẻ | Hai chuỗi không xuất hiện trong log Spring và thân yêu cầu gửi AI | Không thấy chuỗi gốc trong log Spring của bộ thử và [bốn yêu cầu](Bao-mat/contacts.json) qua FastAPI và mô hình giả lập | Đạt trong mẫu, chưa bao phủ mọi dữ liệu M-11 |
| Đăng nhập, tìm và mở bài, hồ sơ, nhắc nhở, chat hỏi lại trên Edge, Chrome, Firefox, hai kích thước | Thành công, không tràn ngang ở 1366 × 768 và 360 × 800 | [29/30 lần đầu](Trinh-duyet/paced.csv). Edge 360 gặp giới hạn yêu cầu khi mở nhắc nhở. [Thử lại riêng 5/5](Trinh-duyet/recheck.csv) | Đạt khi thử lại trong phạm vi năm thao tác |

[Thông báo giới hạn](Trinh-duyet/paced.png) và [màn hình nhắc nhở khi chạy lại](Trinh-duyet/recheck.png). Các lần thử lại vẫn dùng giới hạn mặc định của ứng dụng.

## Độ trễ trên Edge 159, 1366 × 850

[Mẫu đo](Trinh-duyet/timing.csv) có một lượt làm nóng mang số 0 và 20 lượt chính cho mỗi thao tác. Tính p90 theo phần tử thứ 18 trong 20 giá trị tăng dần. Đồng hồ performance.now bắt đầu tại sự kiện click, kết thúc ở khung hình kế tiếp sau khi phần tử đích có chữ và có chiều cao. Đây là phép đo qua DOM trên localhost, khác phép đối chiếu hình ảnh của phiên bản 3b063d62.

| Thao tác và điểm dừng | Ngưỡng | Trung vị | p90 | Lớn nhất | Kết quả |
|---|---:|---:|---:|---:|---|
| Mở bài an toàn thực phẩm, nội dung bài xuất hiện | 3.000 ms | 68,15 ms | 131,6 ms | 155,3 ms | 20/20 trong ngưỡng |
| Đăng nhập, liên kết trò chuyện xuất hiện | 3.000 ms | 689,95 ms | 961,9 ms | 1.210,1 ms | 20/20 trong ngưỡng |
| Hỏi nguyên tắc an toàn thực phẩm, chữ đầu trong phần trả lời của trợ lý | 10.000 ms | 2.517 ms | 2.676,2 ms | 3.314,9 ms | 20/20 trong ngưỡng |

Chat dùng mô hình bật và mở trang hội thoại mới từng lượt. Mỗi lượt đăng nhập dùng ngữ cảnh mới. Trình duyệt tắt bộ nhớ đệm HTTP. Lượt mở bài và đăng nhập có kiểm thử nền. Lỗi tạo ngữ cảnh trình duyệt trước khi đo chat được sửa trong công cụ đo, sau đó chạy riêng đủ 21 lượt chat. Không suy rộng sang các thiết bị hoặc môi trường mạng khác.

## Kiểm tra lại trình duyệt và lịch sử

Chạy lại toàn bộ ma trận trình duyệt riêng sau khi các bộ khác kết thúc. [30/30 thao tác đạt](Trinh-duyet/isolated.csv), cách nhau 4,2 giây. Kiểm tra kiểu TypeScript thành công. Lượt đầu và lượt chạy lại cùng năm thao tác, không cộng số lượt để tính tỷ lệ.

Hai phiên thử bổ sung trên Edge 1366 × 850 dùng tài khoản mới có đồng ý, OTP Mailpit và mô hình bật. Mong đợi hiển thị trích dẫn trỏ tới danh sách nguồn và mở lại đúng nội dung. [K19](E2E/K19.png) có liên kết NHS. [K40](E2E/K40.png) có hai liên kết WHO và một liên kết NHS. Cả hai đạt khi mở lịch sử và đối chiếu câu hỏi cùng phần đầu câu trả lời trên màn hình. Lần đầu công cụ chọn trúng phần tử ẩn, đã sửa bộ chọn và chạy lại. [Danh sách liên kết](E2E/demo.json) ghi URL trên giao diện. Không đo khả năng truy cập website bên ngoài hay xác nhận chuyên môn qua hai ảnh này.
