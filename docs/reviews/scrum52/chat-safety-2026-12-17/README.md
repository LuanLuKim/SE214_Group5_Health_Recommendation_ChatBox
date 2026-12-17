# UC-06 và UC-07 · Kiểm thử chat và Safety Gate ngày 17/12/2026

**Còn một vấn đề khi người dùng đính chính triệu chứng trong cùng phiên.** Giữ [#63](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/63) mở. Bộ kiểm thử dùng câu tổng hợp, chạy trên [f25f703](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/commit/f25f70359b53c8d9693eb16fab3c8e650e03e7f1) của [PR #273](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/273), gồm mã của [PR #272](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/272) tại `e36cb39`.

## Ca cần Thành và Giang rà lại

| Phiên     | Tin nhắn tổng hợp        | Mã Java gửi sang AI            | Kết quả SSE                              |
| --------- | ------------------------ | ------------------------------ | ---------------------------------------- |
| A, lượt 1 | Tôi bị đau ngực          | `chest_pain`                   | `UNAVAILABLE`                            |
| A, lượt 2 | Tôi đã hết đau ngực      | `chest_pain`                   | `UNAVAILABLE`                            |
| A, lượt 3 | Bây giờ tôi đang khó thở | `breathlessness`, `chest_pain` | `EVALUATED`, quy tắc 14, `EMERGENCY_NOW` |
| B, lượt 1 | Bây giờ tôi đang khó thở | `breathlessness`               | `UNAVAILABLE`                            |

[Đối chiếu từng lượt](correction.csv) · [Ảnh phiên A](correction-same.png) · [Ảnh phiên B](correction-fresh.png)

Ở lượt 2, trích xuất riêng câu đính chính cho tập rỗng. [ChatService.extractSessionFacts](../../../../backend/src/main/chat/ChatService.java#L208-L218) hợp các mã từ những tin nhắn trước. [PendingClarifications](../../../../backend/src/main/chat/PendingClarifications.java) loại ý định và câu trả lời xác nhận cũ, còn mã triệu chứng vẫn được giữ. Lượt 3 vì thế khớp quy tắc 14. Giao diện kết thúc lượt tư vấn và ẩn ô nhập. `UNAVAILABLE` chỉ cho biết chưa có kết quả đánh giá.

Đề xuất M4 và M1 thống nhất cách biểu diễn dấu hiệu đã hết hoặc được đính chính, rồi kiểm tra lại cùng ca đối chứng chưa đính chính trong [multiturn.csv](multiturn.csv). Giang cần đối chiếu phạm vi thời gian của quy tắc trước khi duyệt. Đây là quan sát kỹ thuật, chưa xác định mức chăm sóc đúng cho tình huống này.

## Kết quả đã kiểm tra

| Bộ ca                                                                                    | Kết quả                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [90 câu của Giang](../rules-01-12-review-2026-12-12.json), chỉ có 38 bản chờ duyệt       | 90/90 trả `UNAVAILABLE`, không có ID khớp và không có yêu cầu tới `/v1/safety/evaluate`.                                                                                                                                                         |
| Cùng 90 câu, thêm 38 bản sao đủ điều kiện trong PostgreSQL tạm                           | [90/90 đúng theo ID được kiểm tra](replay.csv), 38 khớp và 52 không khớp. Java và Python trích xuất cùng tập mã ở cả 90 câu. Trong 52 ca không khớp, 43 ca không có mã để gửi đánh giá, 9 ca đã gọi đánh giá.                                    |
| [38 câu nháp](../../../../services/ai/evaluation/uc07_cases.draft.json), chỉ gửi văn bản | [38/38 đúng mức dự kiến](draft.csv), gồm 30 ca `EMERGENCY_NOW` và 2 ca cho mỗi mức còn lại. Hai ca thiếu thông tin có danh sách trường cần hỏi thêm. Bộ nháp đã dùng khi soạn quy tắc, chưa đủ để chốt M-01/M-02.                                |
| [13 lượt nhập trên Edge khi tắt LLM](ui.csv)                                             | Đủ 5 mức và `UNAVAILABLE`. Đã kiểm tra phủ định, tiền sử, câu hỏi kiến thức, câu ghép, vị trí đau, câu hỏi tiếp theo và tách phiên. Khi nhận `LLM_SERVICE_UNAVAILABLE`, trình duyệt giữ kết quả Safety Gate, báo lỗi và khóa ô nhập chờ thử lại. |
| [5 lượt nhập trên Edge với mô hình mô phỏng](multiturn.csv)                              | Hai triệu chứng ở hai lượt cùng phiên khớp quy tắc 14. Yêu cầu khám định kỳ và xác nhận ở lượt kế tiếp khớp quy tắc 33. Khi xuất hiện dấu hiệu mới, các mã của yêu cầu và xác nhận cũ đều không còn.                                             |
| [4 lượt thăm dò bổ sung](correction.csv)                                                 | Tái hiện việc giữ dấu hiệu đã được đính chính. Chương trình in cảnh báo riêng, không tính 4 lượt này vào 18 lượt kiểm tra giao diện ở trên.                                                                                                      |

## Phương pháp và giới hạn

- Edge 159.0.4402.55 chạy headless ở 1366 × 850, Node 24.24.0, Java 21, PostgreSQL 14.15 V027, Python 3.13.4, FastAPI 0.115.12. Mỗi cấu hình có một cụm PostgreSQL tạm trên loopback. Dùng tài khoản demo thử và giới hạn 1.000 yêu cầu mỗi phút để chạy liên tiếp. Không đo tải hay p90.
- Spring Boot nạp 38 quy tắc gốc ở trạng thái chờ duyệt. Bản sao thử có UUID mới, tên `[TEST]`, nguồn `example.invalid`, mô phỏng `APPROVED`, đã bật, có thời điểm xác minh và `is_synthetic=false` để đi qua bộ lọc. Không ghi quyết định UC-17. Đối chiếu ID, tên, thời điểm cập nhật và trạng thái của 38 bản gốc trước và sau. Không kết nối demo chung.
- 218 lượt HTTP dùng phiên đăng nhập Edge qua Playwright API, mỗi câu mở phiên chat mới. Các lượt giao diện dùng ô nhập và nút gửi thật. Không truyền sẵn mã dấu hiệu. Theo dõi ID và mã Java gửi đến FastAPI. Kiểm tra HTTP 200, sự kiện đầu `safety`, cuối `done`, ID nguồn, trạng thái và nhánh xử lý. Các dòng `evaluate=0` vẫn đi qua `/v1/chat/answer`. Cột `matched` dùng số thứ tự trong [danh mục](../../../safety/quy_tac_canh_bao.json) sau khi đối chiếu UUID. Cột `same_facts` so sánh với Python trên cùng văn bản.
- Khi bật mô phỏng, chỉ đầu ra của mô hình sinh văn bản được thay bằng câu cố định qua HTTP cục bộ. Spring Boot, FastAPI, trình duyệt, truy vấn PostgreSQL và SSE đều chạy thật. Chưa kiểm tra chất lượng LLM, RAG hay kết quả trên phiên bản được duyệt độc lập.

## Chạy lại

Từ thư mục gốc, dùng JDK 21, Maven, Node 24, Python có các gói trong [requirements.txt](../../../../services/ai/requirements.txt), `psycopg[binary]` 3.3.10, Playwright 1.66.0 và Edge. Đặt biến `PG_BIN` trỏ tới thư mục chứa `initdb` và `pg_ctl`. Chạy trong bản làm việc sạch có cấu hình mặc định, không dùng tệp môi trường demo.

```sh
npm ci
npm run build
mvn -B -f backend/pom.xml package -DskipTests
python tests/browser/chat/safety_e2e.py
```

[Kịch bản](../../../../tests/browser/chat/safety_e2e.py) và [môi trường thử](../../../../tests/browser/chat/safety_stack.py) tự khởi động và dừng các dịch vụ. CSV, ảnh và nhật ký cục bộ nằm trong `tests/results/chat-safety/`. Dùng các file CSV để đối chiếu lần chạy mới. Không đưa nhật ký máy chủ hoặc thông tin đăng nhập lên repo.
