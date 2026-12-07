# M4 Hội thoại với trợ lý AI

Use case: **UC-06, UC-08, UC-09**. Phụ trách: Đặng Việt Thành (`Vncnt-uit`).

## Vị trí

- Backend (Spring Boot): `backend/src/main/chat/`, bắt đầu từ `ChatController.java`
- Frontend: `apps/web/src/modules/chat/`
- Migration: `database/migrations/` (V004__chat.sql)
- Kiểu dữ liệu cho frontend: `packages/contracts/src/index.ts`
- Kiến trúc và công nghệ: `docs/TECH_STACK.md`, `docs/MODULES.md`

## Giao diện công khai cho module khác

`api/AnonymousFeedbackQuery` (M2, hàng đợi phản hồi UC-17): chỉ đọc, chỉ có ở `DATA_MODE=postgres`, cài đặt `JdbcAnonymousFeedbackQuery`. Trả lý do, ghi chú, cặp hỏi–đáp khi người dùng chủ động chia sẻ, trạng thái `OPEN`/`RESOLVED`; email và số điện thoại bị che (`PiiRedactor`); không có user, phiên, tin nhắn hay lịch sử. Đánh dấu đã xử lý và ghi `review_events` là việc của hàng đợi M2.

`api/AnonymousFeedbackResolution` (phase 3 #58): bridge ghi riêng, cài đặt `JdbcAnonymousFeedbackResolution`, chỉ `postgres`. M2 đã kiểm quyền/CSRF gọi `resolve(id, actionNote)` trong transaction để khóa và chuyển một snapshot OPEN → RESOLVED; bridge yêu cầu `Propagation.MANDATORY`. Trả lại snapshot và ghi chú hành động đã che email/số điện thoại; không sửa note/attachment của người gửi. M2 lưu event/actor cùng transaction, lỗi thì hai bên cùng rollback. Query chỉ đọc giữ nguyên chữ ký; M2 không ghi trực tiếp bảng M4.

## Hiện trạng và ranh giới

Lịch sử hội thoại và phản hồi ở đây. `ChatService` gọi `SafetyEvaluator` (`safety.api` của M1) ngay tại backend để lấy `SafetyDecision` duy nhất, sau đó chuyển `safety_decision` (không gửi `rules`) cùng `chunks` lấy từ `KnowledgeRetriever` (M2; tối đa `app.chat.rag.max-chunks`, chunk sai giới hạn của dịch vụ AI bị bỏ, retriever lỗi thì gửi danh sách rỗng) sang `services/ai` (`/v1/chat/answer`) để thực thi RAG, LLM, kiểm tra đầu ra và streaming SSE trên executor riêng (`chatStreamExecutor`). Khi `SafetyEvaluator` trả `UNAVAILABLE` hoặc gặp lỗi, hệ thống fail-closed giữ `status=UNAVAILABLE`, `careLevel=null` (không bao giờ hạ về nguy cơ thấp); nếu tiếp tục gọi LLM cho câu hỏi giáo dục sức khỏe chung, prompt buộc LLM giữ nguyên giới hạn `UNAVAILABLE` và UI hiển thị trạng thái chưa đánh giá được rủi ro lâm sàng. Gọi FastAPI qua `PythonServiceClient` có `@Qualifier("aiService")`, chỉ gửi dữ liệu tối thiểu (không họ tên, email). Phản hồi "chưa hữu ích" gửi sang hàng đợi UC-17 dưới dạng ẩn danh.

## Cách mở rộng

- `*Controller` chỉ đọc HTTP và trả `ApiResponse`; nghiệp vụ trong `*Service`; SQL trong `*Repository` (dùng `JdbcClient`, luôn truyền tham số, không nối chuỗi giá trị người dùng).
- Module khác chỉ dùng kiểu trong package `api` (hoặc interface công khai) của module này, không gọi repository hay bảng của nhau.
- Route riêng tư được bảo vệ bởi Spring Security filter chain. Lỗi trả cùng JSON envelope và request ID; không ghi body, hồ sơ, prompt hay token vào log.
- Thay đổi cơ sở dữ liệu: thêm migration mới `VNNN__<module>_<mô-tả>.sql`, không sửa migration đã áp dụng.
- Test đặt ở `tests/backend/java/.../chat/`; test cần cơ sở dữ liệu dùng `support/TestDatabase` (PostgreSQL nhúng, không cần Docker). Chạy `mvn -f backend/pom.xml verify`.
