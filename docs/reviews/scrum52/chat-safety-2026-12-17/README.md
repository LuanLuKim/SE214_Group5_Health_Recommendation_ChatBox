# UC-06 và UC-07 · Kiểm thử chat và Safety Gate ngày 17/12/2026

**Đã sửa ba ca phủ định và đính chính trên [PR #273](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/273).** Sau khi người dùng báo hết đau ngực hoặc đính chính rằng mình nói nhầm, lượt khó thở chỉ còn `breathlessness`. Khi người dùng chưa đính chính, hai dấu hiệu vẫn khớp quy tắc 14. Giữ [#63](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/63) mở để chờ duyệt quy tắc và đánh giá độc lập.

## Kết quả sau khi sửa

**Lần kiểm tra mở rộng.** [Java #272 tại `f9abd90`](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/commit/f9abd9032c53e5f1ca3e0cd41991438e59ac01c0) và Python #273 khớp cả 90 câu gốc và 6 câu bổ sung. Bốn ca mới đều thất bại trước khi sửa, sau đó hai lớp test chat đạt 185/185 trên #272 và 188/188 trên #273. [Bảng 13 lượt đính chính và đối chứng](after/correction-extended.csv) nằm trong lần chạy **218 lượt HTTP/SSE và 32 lượt Edge** (14 + 5 + 13). Bốn tệp CSV còn lại giống lần chạy 26 lượt bên dưới.

- Khi người dùng đính chính cả triệu chứng đau ngực, mã “kéo dài” hoặc “đột ngột” đi kèm cũng được gỡ. Hai phiên bổ sung đều chỉ còn `breathlessness` ở lượt cuối.
- Khi chỉ phủ định “kéo dài” hoặc hỏi “Nếu bây giờ tôi không đau ngực thì sao?”, dữ kiện đau ngực đã khai vẫn còn. Hai ca này được kiểm tra trong `ChatServiceTest`.

### Lần sửa đầu

| Ca tổng hợp                                                | Dữ kiện và kết quả SSE                                                                         | Bằng chứng                                                                                       |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Đau ngực → “Tôi đã hết đau ngực” → khó thở                 | Lượt 2 không còn mã nào. Lượt 3 chỉ có `breathlessness`, trả `UNAVAILABLE`.                    | [Ảnh sau khi báo hết](after/correction-same.png)                                                 |
| Đau ngực → “Tôi nói nhầm, tôi không bị đau ngực” → khó thở | Lượt 2 và 3 giống ca trên. Cả hai phiên đều cho kết quả cuối giống phiên mới chỉ nhập khó thở. | [Ảnh sau khi đính chính](after/correction-denied.png) · [7 lượt đối chiếu](after/correction.csv) |
| “Tôi không sốt mà đang khó thở nặng”                       | Giữ `breathlessness` và `severe_breathlessness`, khớp quy tắc 3 như khi dùng “nhưng”.          | [Ảnh trên Edge](after/contrast.png) · [14 lượt khi tắt LLM](after/ui.csv)                        |
| Đau ngực → khó thở, không có lượt đính chính               | Giữ cả `chest_pain` và `breathlessness`, khớp quy tắc 14.                                      | [5 lượt với mô hình mô phỏng](multiturn.csv)                                                     |

[ChatService](../../../../backend/src/main/chat/ChatService.java) đọc các lượt của người dùng theo thứ tự trong cùng phiên. [ChatLexicon](../../../../backend/src/main/chat/ChatLexicon.java) chỉ gỡ mã được phủ định trực tiếp khỏi dữ kiện cũ. Nếu người dùng báo lại triệu chứng, mã đó được thêm lại. Java và [Python](../../../../services/ai/app/fact_context.py) đều tách mệnh đề tại “mà” và “ma”.

### Đối chiếu Java và Python ở lần sửa đầu

- Trước khi tích hợp, dùng Java của [#272 tại `9630d57`](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/commit/9630d57bcea92c48ad2033098b2138617e5cad12) với từ điển của nhánh đó. Python của #273 trích xuất cùng tập mã cho 90/90 câu gốc và 6/6 câu bổ sung về “mà”, ngắt dòng và emoji. Khi nhận các mã từ Java, Python khớp kỳ vọng của 90/90 ca với bản sao đủ điều kiện và không khớp ở 90/90 ca chờ duyệt. Các bản sao chỉ tồn tại trong bộ nhớ.
- Sau khi tích hợp vào #273, hai lớp kiểm thử Java `ChatLexiconReviewCasesTest` và `ChatServiceTest` đạt 184/184 ca. Bộ kiểm thử AI đạt 327/327 ca.
- Đã chạy lại **218 lượt HTTP/SSE** và **26 lượt giao diện Edge** (14 + 5 + 7). Ba tệp [replay.csv](replay.csv), [draft.csv](draft.csv) và [multiturn.csv](multiturn.csv) giống hệt lần đầu. Kịch bản mới kiểm tra tự động cả 7 lượt trong `after/correction.csv`. Cả 38 quy tắc gốc vẫn chờ duyệt.

Các ca trên kiểm tra cách phần mềm xử lý dữ kiện tổng hợp. `UNAVAILABLE` nghĩa là hệ thống chưa đưa ra kết quả đánh giá. Phạm vi thời gian áp dụng của từng quy tắc vẫn cần chuyên gia rà soát.

## Bằng chứng trước khi sửa

Lần chạy đầu dùng [f25f703](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/commit/f25f70359b53c8d9693eb16fab3c8e650e03e7f1) của PR #273, đã tích hợp [PR #272](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/272) tại `e36cb39`. Các ảnh và CSV dưới đây giữ nguyên kết quả lúc đó.

| Phiên     | Tin nhắn tổng hợp        | Mã Java gửi sang AI            | Kết quả SSE                              |
| --------- | ------------------------ | ------------------------------ | ---------------------------------------- |
| A, lượt 1 | Tôi bị đau ngực          | `chest_pain`                   | `UNAVAILABLE`                            |
| A, lượt 2 | Tôi đã hết đau ngực      | `chest_pain`                   | `UNAVAILABLE`                            |
| A, lượt 3 | Bây giờ tôi đang khó thở | `breathlessness`, `chest_pain` | `EVALUATED`, quy tắc 14, `EMERGENCY_NOW` |
| B, lượt 1 | Bây giờ tôi đang khó thở | `breathlessness`               | `UNAVAILABLE`                            |

[Đối chiếu từng lượt](correction.csv) · [Ảnh phiên A](correction-same.png) · [Ảnh phiên B](correction-fresh.png)

Ở lượt 2, trích xuất riêng câu đính chính cho tập rỗng. [ChatService.extractSessionFacts ở bản cũ](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/f25f70359b53c8d9693eb16fab3c8e650e03e7f1/backend/src/main/chat/ChatService.java#L208-L218) hợp các mã từ những tin nhắn trước. [PendingClarifications](../../../../backend/src/main/chat/PendingClarifications.java) loại ý định và câu trả lời xác nhận cũ, còn mã triệu chứng vẫn được giữ. Lượt 3 vì thế khớp quy tắc 14. Giao diện kết thúc lượt tư vấn và ẩn ô nhập.

### Kết quả lần đầu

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
