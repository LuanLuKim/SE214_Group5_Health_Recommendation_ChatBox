# M2 Tra cứu & quản lý nội dung

Use case: **UC-10, UC-11, UC-15, UC-17**. Phụ trách: Trường Giang (`Ziang05`).

## Vị trí

- Backend (Spring Boot): `backend/src/main/knowledge/`, bắt đầu từ `KnowledgeController.java`
- Frontend: `apps/web/src/modules/knowledge/`
- Migration: `database/migrations/` (V002__knowledge.sql)
- Kiểu dữ liệu cho frontend: `packages/contracts/src/index.ts`
- Kiến trúc và công nghệ: `docs/TECH_STACK.md`, `docs/MODULES.md`

## Giao diện công khai cho module khác

`api/KnowledgeSearch` (tra cứu; M1 lấy cơ sở y tế), `api/KnowledgeRetriever` (M4 lấy chunk RAG; `JdbcKnowledgeRetriever` là bean trong profile `postgres`, #209 phase 2), `review/ReviewSubjectHandler` và `review/ReviewHandlers` (hàng đợi duyệt UC-17)

## Hiện trạng và ranh giới

Tra cứu công khai chỉ trả nội dung `APPROVED` có `verified_at`. UC-11: cơ sở y tế chỉ được trả khi có tên nguồn, URL nguồn và `verified_at`; lọc theo tên, tỉnh/thành, chuyên khoa (AND), tối đa 20; chi tiết `GET /facilities/{id}` (xem `docs/API.md`). M1 dùng `KnowledgeSearch.facilities(FacilityFilter)` và `facility(UUID)`. `SyntheticKnowledgeSearch` dùng khi `DATA_MODE=mock`, `JdbcKnowledgeSearch` khi `DATA_MODE=postgres`.

UC-15 nằm trong `authoring/`: `ContentAuthoringController` (route), `ArticleDrafts`/`TemplateDrafts` (một `DraftService` chung: tạo, sửa, xóa, gửi duyệt), `ArticleDraftRepository`/`TemplateDraftRepository` (SQL, kiểm trạng thái và `revision` ngay trong câu lệnh ghi). Mẫu kế hoạch ghi vào `lifestyle.templates`, bảng M6 đọc mẫu đã duyệt; không xóa mẫu đang được lộ trình dùng. UC-15 không tự duyệt: bản gửi duyệt chuyển sang hàng đợi UC-17.

UC-17 (phần M2 và code dùng chung): một hàng đợi, một bản ghi quyết định (`knowledge.review_events`), một API `/api/v1/knowledge/reviews`, một màn hình Quản trị nội dung. Hàng đợi kiểm tra quyền, mở giao dịch, ghi `review_events`, rồi gọi `ReviewHandlers.apply(decision)` trong cùng giao dịch; `ReviewHandlers` chuyển cho `ReviewSubjectHandler` của module sở hữu (mỗi loại đúng một handler, trùng thì không khởi động; loại chưa có handler thì từ chối để hàng đợi hoàn tác). Phản hồi ẩn danh đọc qua `chat.api.AnonymousFeedbackQuery`. Phần M2 còn có kiểm định kết quả của agent và xử lý phản hồi ẩn danh.

## Cách mở rộng

UC-17 / #58 phase 5: nghiệm thu backend và giữ contract feedback hiện tại (`status`, `note`; nguyên nhân/hành động mô tả trong note). `ReviewApiTest` kiểm tra mẫu sau duyệt thật sự được chọn ở M6, chỉ quy tắc đã duyệt được gửi tới Safety Gate và PASS của kiểm định không công khai bài/mẫu/quy tắc/chunk. `AgentCheckApiTest` kiểm tra cả đọc chi tiết và cookie cũ sau khi thu hồi quyền. Bằng chứng và giới hạn nghiệm thu: [báo cáo phase 5](../../../../docs/reviews/uc17-backend-phase5-2026-12-07.md).

UC-17 / #209 phase 2: `JdbcKnowledgeRetriever` tìm full-text trên `knowledge.chunks.search` bằng cấu hình `simple`: chuẩn hóa NFC câu hỏi, bỏ từ đệm (`app.knowledge.retrieval.stop-words`), chunk cần ít nhất `min-matched-terms` từ còn lại, xếp theo điểm 55% `ts_rank_cd` chuẩn hóa (tùy chọn 32) cộng 45% bình phương tỷ lệ từ khớp. Nếu bằng điểm, ưu tiên số từ khớp cao hơn rồi UUID chunk tăng dần. Trong 10 đoạn hợp lệ đầu, ưu tiên hai đoạn mỗi URL và dùng các đoạn còn lại nếu thiếu. Không fallback substring hoặc gửi tất cả chunk khi truy vấn rỗng. Chỉ trả chunk APPROVED, `rag_eligible`, bản dịch hợp lệ, bài cha APPROVED/đã xác minh/không synthetic; bỏ cờ `foreign_service` và `stale_source`. Loader loại `expert_reference` trước khi lưu, bảng không có cột corpus. Kết quả giữ nguyên văn bản, tiêu đề bài cha và trích dẫn (ID/tên/ngày xác minh bài cha, URL chunk); bỏ trường trống, quá giới hạn hoặc URL HTTP(S) không hợp lệ trước khi tính đủ limit (tối đa 20). Đọc theo batch có giới hạn trong snapshot nhất quán. Chưa nạp dữ liệu M7 thật (#50).

UC-17 / #209 phase 3: `ChunkReviewConfig` đăng ký một `ChunkReviewHandler` trong profile `postgres`. Registry duyệt chung gọi handler trong transaction chứa event; handler từ chối chạy ngoài transaction. Callback ARTICLE dùng bean thật để đồng bộ eligibility cùng event/trạng thái bài, bất kể thứ tự duyệt bài/chunk. `ChunkRagIntegrationTest` kiểm tra wiring, rollback, quyết định trùng và chat có phiên/quyền/consent lấy chunk qua retriever thật rồi gửi trích dẫn sang AI giả lập. Không gọi LLM thật trong kiểm thử. `ChunkReviewReader` đưa đoạn `DRAFT`/`PENDING_REVIEW` vào hàng đợi chung `/knowledge/reviews?subjectType=CHUNK`; không mở endpoint riêng và không tự duyệt dữ liệu.

UC-17 phase 2–3 của #58: [docs/UC17_REVIEW_CONTRACT.md](../../../../docs/UC17_REVIEW_CONTRACT.md), `ReviewController`/`ReviewService`/`ReviewEventRepository` triển khai ba route review. `ReviewSubjectReader` đọc snapshot qua module sở hữu (M2 `ContentReviewRepository`, M1 `RuleReviewRepository`); M2 có `ContentReviewHandler` cho bài/mẫu, M1 giữ handler RULE hiện có. Queue đọc/phân trang trong snapshot nhất quán, ghi quyết định với khóa row + token SHA-256, event và handler cùng transaction. `FeedbackController`/`FeedbackService` triển khai GET/PATCH phản hồi ẩn danh qua các interface M4: đọc `AnonymousFeedbackQuery`, ghi `AnonymousFeedbackResolution`, cùng transaction với review event. Query và ghi chú hành động dùng cơ chế che thông tin liên hệ của M4, không lộ ID người gửi hoặc ghi đè snapshot. `AgentCheckController`/`AgentCheckService`/`AgentCheckRepository` ghi và đọc kiểm định thủ công (`knowledge.agent_checks`), không tự chạy LLM. Giao diện thuộc #124.

- `*Controller` chỉ đọc HTTP và trả `ApiResponse`; nghiệp vụ trong `*Service`; SQL trong `*Repository` (dùng `JdbcClient`, luôn truyền tham số, không nối chuỗi giá trị người dùng).
- Module khác chỉ dùng kiểu trong package `api` (hoặc interface công khai) của module này, không gọi repository hay bảng của nhau.
- Route riêng tư được bảo vệ bởi Spring Security filter chain. Lỗi trả cùng JSON envelope và request ID; không ghi body, hồ sơ, prompt hay token vào log.
- Thay đổi cơ sở dữ liệu: thêm migration mới `VNNN__<module>_<mô-tả>.sql`, không sửa migration đã áp dụng.
- Test đặt ở `tests/backend/java/.../knowledge/`; test cần cơ sở dữ liệu dùng `support/TestDatabase` (PostgreSQL nhúng, không cần Docker). Chạy `mvn -f backend/pom.xml verify`.
