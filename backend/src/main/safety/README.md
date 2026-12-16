# M1 Safety Gate & quy tắc cảnh báo

Use case: **UC-07, UC-16 (+ phần M1 của UC-17)**. Phụ trách: Bảo Quỳnh (`DontMadWhenBad`).

## Vị trí

- Backend (Spring Boot): `backend/src/main/safety/`, bắt đầu từ `SafetyController.java`
- Frontend: `apps/web/src/modules/safety/`
- Migration: `database/migrations/` (V001__safety.sql, V007__safety_drafts.sql)
- Kiểu dữ liệu cho frontend: `packages/contracts/src/index.ts`
- Kiến trúc và công nghệ: `docs/TECH_STACK.md`, `docs/MODULES.md`

## Giao diện công khai cho module khác

`api/SafetyEvaluator` (M4 gọi trước mọi câu trả lời AI), `api/SafetyDecision`, `api/CareLevel`

## Kiểm tra UC-07 bằng mã dữ kiện

`POST /api/v1/safety/evaluate` dành cho chuyên gia có quyền `SAFETY_RULE_MANAGE`, dùng phiên xác thực và CSRF như UC-16. Ví dụ nội dung yêu cầu là `{"facts":["routine_checkup_requested"]}`. Chỉ chấp nhận một mảng 1–100 mã từ `config/safety_facts.json`. Máy chủ từ chối quy tắc do client gửi, mã lạ hoặc trường thừa với HTTP 400. Phản hồi HTTP 200 chứa `data` theo `SafetyDecision`. Khi thiếu quy tắc đã duyệt hoặc AI không khả dụng, kết quả là `UNAVAILABLE`. Chat tiếp tục gọi trực tiếp `SafetyEvaluator` sau kiểm tra đồng ý xử lý dữ liệu.

Xem [nguồn, cách hỏi thêm và đánh giá thử](../../../docs/safety/quy_tac_canh_bao.md).

## Hiện trạng và ranh giới

Bộ đánh giá Safety Gate thật đặt trong `services/ai` (FastAPI); module này giữ quy tắc, nháp UC-16 (`RuleDraftService`, `RuleRepository`) và lớp gọi sang FastAPI. Chưa có quy tắc được duyệt thì trả `UNAVAILABLE`, không bao giờ tự trả mức thấp.

Điểm nạp quy tắc duy nhất cho Safety Gate là `RuleRepository.listEvaluable()` (UC-07): chỉ quy tắc `APPROVED`, đang bật, đã xác minh nguồn và không phải dữ liệu giả lập. Nháp UC-16 không bao giờ tự vào tập này: tạo, sửa, gửi duyệt chỉ đổi sang `DRAFT`/`PENDING_REVIEW`, không đụng `is_active`. Bộ quy tắc mẫu cho test (đủ 5 mức, đủ 5 trạng thái) ở `tests/backend/resources/safety/sample-rules.sql`; seed dev không chứa quy tắc đã duyệt.

Phần M1 của UC-17 (#91): `RuleReviewHandler` xử lý `RULE` đang chờ duyệt. Duyệt một quy tắc hợp lệ sẽ ghi mốc xác minh nguồn và bật quy tắc; trả lại cần lý do và giữ quy tắc ngoài tập đánh giá. Không xử lý quy tắc giả lập.

Hàng đợi M2 (#58) phải kiểm tra quyền người duyệt, ghi `knowledge.review_events` và gọi handler trong cùng giao dịch để cả hai thay đổi cùng được lưu hoặc hoàn tác. Handler không tự ghi lịch sử, không cung cấp endpoint và không thay thế kiểm tra quyền. Cần chốt hợp đồng này với M2 trước khi nối vào luồng chung.

Phần chunk M7: `knowledge/chunks/ChunkReviewHandler` xử lý loại `CHUNK`. Code đặt trong module `knowledge` vì chỉ module đó được đọc, ghi `knowledge.*`. Hợp đồng:

- Nhận chunk `DRAFT` (trạng thái loader nạp vào) hoặc `PENDING_REVIEW`. Chunk đã có quyết định hoặc `RETIRED` thì từ chối; chunk có văn bản mới được loader đưa về `DRAFT`.
- Duyệt: `review_status = 'APPROVED'`. `rag_eligible = true` chỉ khi bài cha đã `APPROVED`, có `verified_at`, không phải dữ liệu giả lập, **và** `translation_status` là `NULL` (chunk gốc tiếng Việt), `auto_verified` hoặc `reviewer_corrected`. Chunk `pending`/`flagged` vẫn ghi nhận quyết định nhưng không được bật.
- Trả lại: bắt buộc có lý do, `review_status = 'RETURNED'`, `rag_eligible = false`.
- Sau khi đổi trạng thái bài, M2 gọi `articleReviewed(articleId)` trong cùng giao dịch. Nhờ vậy duyệt bài trước hay chunk trước đều cho cùng kết quả, và bài bị rút thì chunk bị tắt.
- Cờ `stale_source`, `ui_leftover`, `foreign_service` không tự loại chunk khi duyệt; người duyệt thấy cờ, bộ truy xuất RAG (M2) lọc theo thống nhất trên #50.

Handler chunk **đã đăng ký bean** qua `knowledge.chunks.ChunkReviewConfig` trong profile `postgres` (#209, phase 3). V025 cung cấp bảng `knowledge.chunks` và CHECK `CHUNK` của `review_events`; kiểm thử dùng migration thật. Bean có proxy transaction `MANDATORY`, được đưa vào `ReviewHandlers` và callback ARTICLE hiện có. `ChunkRagIntegrationTest` kiểm tra hai thứ tự duyệt, rollback event/trạng thái, đồng bộ eligibility và payload RAG gửi sang AI. `ChunkReviewReader` đưa đoạn `DRAFT`/`PENDING_REVIEW` vào hàng đợi chung `/knowledge/reviews`; không có hàng đợi hay màn hình duyệt riêng.

## Cách mở rộng

- `*Controller` chỉ đọc HTTP và trả `ApiResponse`; nghiệp vụ trong `*Service`; SQL trong `*Repository` (dùng `JdbcClient`, luôn truyền tham số, không nối chuỗi giá trị người dùng).
- Module khác chỉ dùng kiểu trong package `api` (hoặc interface công khai) của module này, không gọi repository hay bảng của nhau.
- Route riêng tư được bảo vệ bởi Spring Security filter chain. Lỗi trả cùng JSON envelope và request ID; không ghi body, hồ sơ, prompt hay token vào log.
- Thay đổi cơ sở dữ liệu: thêm migration mới `VNNN__<module>_<mô-tả>.sql`, không sửa migration đã áp dụng.
- Test đặt ở `tests/backend/java/.../safety/`; test cần cơ sở dữ liệu dùng `support/TestDatabase` (PostgreSQL nhúng, không cần Docker). Chạy `mvn -f backend/pom.xml verify`.
