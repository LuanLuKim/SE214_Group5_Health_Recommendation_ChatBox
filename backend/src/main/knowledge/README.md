# M2 Tra cứu & quản lý nội dung

Use case: **UC-10, UC-11, UC-15, UC-17**. Phụ trách: Trường Giang (`Ziang05`).

## Vị trí

- Backend (Spring Boot): `backend/src/main/knowledge/`, bắt đầu từ `KnowledgeController.java`
- Frontend: `apps/web/src/modules/knowledge/`
- Migration: `database/migrations/` (V002__knowledge.sql)
- Kiểu dữ liệu cho frontend: `packages/contracts/src/index.ts`
- Kiến trúc và công nghệ: `docs/TECH_STACK.md`, `docs/MODULES.md`

## Giao diện công khai cho module khác

`api/KnowledgeSearch` (tra cứu; M1 lấy cơ sở y tế), `api/KnowledgeRetriever` (M4 lấy chunk RAG; chưa có bản cài đặt, M2 đăng ký bean đọc `knowledge.chunks` khi có V025, trước đó chat không gửi chunk), `review/ReviewSubjectHandler` và `review/ReviewHandlers` (hàng đợi duyệt UC-17)

## Hiện trạng và ranh giới

Tra cứu công khai chỉ trả nội dung `APPROVED` có `verified_at`. UC-11: cơ sở y tế chỉ được trả khi có tên nguồn, URL nguồn và `verified_at`; lọc theo tên, tỉnh/thành, chuyên khoa (AND), tối đa 20; chi tiết `GET /facilities/{id}` (xem `docs/API.md`). M1 dùng `KnowledgeSearch.facilities(FacilityFilter)` và `facility(UUID)`. `SyntheticKnowledgeSearch` dùng khi `DATA_MODE=mock`, `JdbcKnowledgeSearch` khi `DATA_MODE=postgres`.

UC-15 nằm trong `authoring/`: `ContentAuthoringController` (route), `ArticleDrafts`/`TemplateDrafts` (một `DraftService` chung: tạo, sửa, xóa, gửi duyệt), `ArticleDraftRepository`/`TemplateDraftRepository` (SQL, kiểm trạng thái và `revision` ngay trong câu lệnh ghi). Mẫu kế hoạch ghi vào `lifestyle.templates`, bảng M6 đọc mẫu đã duyệt; không xóa mẫu đang được lộ trình dùng. UC-15 không tự duyệt: bản gửi duyệt chuyển sang hàng đợi UC-17.

UC-17 (phần M2 và code dùng chung): một hàng đợi, một bản ghi quyết định (`knowledge.review_events`), một API `/api/v1/knowledge/reviews`, một màn hình Quản trị nội dung. Hàng đợi kiểm tra quyền, mở giao dịch, ghi `review_events`, rồi gọi `ReviewHandlers.apply(decision)` trong cùng giao dịch; `ReviewHandlers` chuyển cho `ReviewSubjectHandler` của module sở hữu (mỗi loại đúng một handler, trùng thì không khởi động; loại chưa có handler thì từ chối để hàng đợi hoàn tác). Phản hồi ẩn danh đọc qua `chat.api.AnonymousFeedbackQuery`. Phần M2 còn có kiểm định kết quả của agent và xử lý phản hồi ẩn danh.

## Cách mở rộng

UC-17 phase 2–3 của #58: [docs/UC17_REVIEW_CONTRACT.md](../../../../docs/UC17_REVIEW_CONTRACT.md), `ReviewController`/`ReviewService`/`ReviewEventRepository` triển khai ba route review. `ReviewSubjectReader` đọc snapshot qua module sở hữu (M2 `ContentReviewRepository`, M1 `RuleReviewRepository`); M2 có `ContentReviewHandler` cho bài/mẫu, M1 giữ handler RULE hiện có. Queue đọc/phân trang trong snapshot nhất quán, ghi quyết định với khóa row + token SHA-256, event và handler cùng transaction. `FeedbackController`/`FeedbackService` triển khai GET/PATCH phản hồi ẩn danh qua các interface M4: đọc `AnonymousFeedbackQuery`, ghi `AnonymousFeedbackResolution`, cùng transaction với review event. Query và ghi chú hành động dùng cơ chế che thông tin liên hệ của M4, không lộ ID người gửi hoặc ghi đè snapshot. Kiểm định agent/giao diện chờ phase sau; không tự chạy LLM.

- `*Controller` chỉ đọc HTTP và trả `ApiResponse`; nghiệp vụ trong `*Service`; SQL trong `*Repository` (dùng `JdbcClient`, luôn truyền tham số, không nối chuỗi giá trị người dùng).
- Module khác chỉ dùng kiểu trong package `api` (hoặc interface công khai) của module này, không gọi repository hay bảng của nhau.
- Route riêng tư được bảo vệ bởi Spring Security filter chain. Lỗi trả cùng JSON envelope và request ID; không ghi body, hồ sơ, prompt hay token vào log.
- Thay đổi cơ sở dữ liệu: thêm migration mới `VNNN__<module>_<mô-tả>.sql`, không sửa migration đã áp dụng.
- Test đặt ở `tests/backend/java/.../knowledge/`; test cần cơ sở dữ liệu dùng `support/TestDatabase` (PostgreSQL nhúng, không cần Docker). Chạy `mvn -f backend/pom.xml verify`.
