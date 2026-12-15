# Database baseline

Một PostgreSQL instance, sáu schema cùng tên module. Không cần sáu database hoặc sáu server.

| Migration                               | Schema    | Bảng nền tảng                                                                   |
| --------------------------------------- | --------- | ------------------------------------------------------------------------------- |
| `V001__safety.sql`                      | safety    | rules                                                                           |
| `V002__knowledge.sql`                   | knowledge | articles, facilities, review_events                                             |
| `V003__health.sql`                      | health    | profiles, daily_metrics, usage_events                                           |
| `V004__chat.sql`                        | chat      | sessions, messages, feedback                                                    |
| `V005__accounts.sql`                    | accounts  | users, user_roles, consents; thêm ownership FK cho các schema trước             |
| `V006__lifestyle.sql`                   | lifestyle | templates, plans, completions, reminders                                        |
| `V007__safety_drafts.sql`               | safety    | thêm nguồn, trường bắt buộc, chuyên khoa cho rules                              |
| `V008__lifestyle_reminders.sql`         | lifestyle | reminders: ngày áp dụng, activity_id; reminder_deliveries chống gửi trùng       |
| `V009__safety_rule_activation.sql`      | safety    | bật trạng thái kích hoạt cho quy tắc đã duyệt                                   |
| `V010__accounts_registration.sql`       | accounts  | chuẩn hóa unique email; consent xử lý dữ liệu/không chẩn đoán; OAuth identities |
| `V011__accounts_email_verification.sql` | accounts  | đăng ký email chờ OTP; lưu challenge đã băm, hạn dùng và số lần thử             |
| `V012__accounts_authentication.sql`    | accounts  | refresh token, giới hạn thử mật khẩu và challenge khôi phục                      |
| `V013__lifestyle_plan_choice.sql`       | lifestyle | templates: mô tả, thời lượng, mục tiêu FR-2.6; plans giữ lịch sử, một lộ trình đang dùng |
| `V014__accounts_deletion_confirmation.sql` | accounts | challenge xác nhận xóa tài khoản qua email (mã đã băm, hạn dùng, số lần thử)  |
| `V015__chat_feedback_handling.sql`      | chat      | feedback: trạng thái xử lý OPEN/RESOLVED và thời điểm xử lý cho UC-17           |
| `V016__accounts_rbac.sql`               | accounts  | roles, permissions, role_permissions, audit log UC-18; mở rộng user_roles       |
| `V017__accounts_self_management.sql`    | accounts/knowledge | thông tin liên hệ/ảnh đại diện; ẩn danh reviewer và actor khi xóa tài khoản |
| `V018__lifestyle_reminder_pause.sql`    | lifestyle | reminders: `disabled_reason` (`PLAN_SWITCH` khi đổi lộ trình tạm tắt nhắc) |
| `V019__lifestyle_plan_summary.sql`      | lifestyle | plans: tóm tắt completion (`completion_count`, `completed_days`) cho lịch sử sau khi dọn dữ liệu chi tiết |
| `V020__lifestyle_retention_indexes.sql` | lifestyle | index cho job dọn dữ liệu M6 (lần gửi theo trạng thái/giờ, nhắc tạm tắt, lộ trình chưa tóm tắt) |
| `V021__knowledge_content_authoring.sql` | knowledge, lifestyle | UC-15: nguồn, bản quyền, người tạo/sửa/gửi duyệt và `revision` cho bài viết và mẫu kế hoạch; mẫu có thêm điều kiện áp dụng, lời nhắc và ngày xác minh |
| `V024__health_profile_sex.sql`          | health    | profiles: `sex` chỉ nhận `FEMALE`, `MALE`, `OTHER`, `UNSPECIFIED` (UC-04) |
| `V025__knowledge_chunks.sql`           | knowledge | chunks M7, full-text search/index GIN và loại CHUNK trong review_events (UC-17, #209) |

Đây là schema khởi đầu, chưa đủ để tuyên bố hoàn thành SRS. Khi triển khai nghiệp vụ, cần versioning/audit và reviewer metadata đầy đủ; thông tin bản quyền và ngày nguồn; quản lý consent; dữ liệu eligibility/allergy phù hợp; lịch retry/delivery idempotency; chính sách retention và deletion cho feedback/backup.

Không suy luận quy tắc/plan được duyệt chỉ từ sự có mặt trong bảng. `review_events.subject_id` là tham chiếu đa loại ở mức ứng dụng; service phải kiểm tra loại và đối tượng. Feedback review snapshot không chứa danh tính trực tiếp, nhưng linkage xóa riêng tư phải được thiết kế trước khi bật dữ liệu thật. Seed có một plan nháp chỉ để kiểm tra liên kết FK, không phải plan được phép áp dụng qua API.

## UC-17 — phase 1 (#58)

`V024_1__knowledge_review_contract.sql` thêm `review_events.subject_version` nullable (không sửa event cũ), index cho hàng đợi/lịch sử và bảng `knowledge.agent_checks` cho các ca kiểm định thủ công tổng hợp. Reviewer dùng FK `ON DELETE SET NULL` như review_events; không gắn user/session/message của người gửi câu hỏi. Ràng buộc từng nguồn tham chiếu và quyền ghi được triển khai ở service phase sau, chưa có API mới chỉ nhờ migration này. Contract: [docs/UC17_REVIEW_CONTRACT.md](../docs/UC17_REVIEW_CONTRACT.md).

Flyway đọc `V024_1` thành version `24.1`, chạy sau V024 và trước V025. Cách đánh số này giữ V025 cho phần chunks/RAG mà tài liệu M2/M7 đang tham chiếu và cho phép tích hợp V025 sau đó theo thứ tự bình thường, không cần `outOfOrder` hay sửa lịch sử Flyway.

## UC-17 — chunks/RAG, phase 1 (#209)

`V025__knowledge_chunks.sql` tạo `knowledge.chunks` theo contract loader M7 đã chốt: liên kết bài cha, khóa chunk duy nhất, văn bản/bản gốc, heading/path, ngôn ngữ, nhãn phạm vi/quy tắc, hash, nguồn và thời điểm crawl, metadata chuẩn hóa/bản dịch. `translation_status` nhận `pending`, `auto_verified`, `flagged`, `reviewer_corrected` hoặc NULL (không cần dịch). Chunk mới mặc định `DRAFT`, `rag_eligible = false`; DB chỉ cho phép bật eligibility khi chunk đã `APPROVED`. Điều kiện bài cha, bản dịch và bộ lọc nguồn thuộc handler/retriever, không được suy ra chỉ từ CHECK này.

Cột `search` được PostgreSQL sinh từ heading và text bằng cấu hình `simple`, có index GIN. V025 mở rộng CHECK của `review_events.subject_type` để nhận CHUNK, giữ nguyên bốn loại cũ và các event đã lưu; không sửa V024/V024_1, không seed hoặc tự duyệt dữ liệu. Kiểm thử loader/handler dùng migration thật; file schema đề xuất trước đây đã bỏ. Retriever đã triển khai ở phase 2 của #209; handler CHUNK đã đăng ký trong profile `postgres` ở phase 3 và đồng bộ eligibility với quyết định duyệt bài trong cùng transaction.

## Migration

Migration chạy bằng Flyway khi backend Spring Boot khởi động với `DATA_MODE=postgres` (bảng lịch sử `public.flyway_schema_history`, mỗi file trong một transaction, chỉ chạy file chưa áp dụng). Tên file theo mẫu `VNNN__<module>_<mô-tả>.sql`, số tăng liên tục, ví dụ `V013__accounts_refresh_tokens.sql`. Database đã migrate bằng runner Node cũ (`public.schema_migrations`) cần tạo lại: `npm run db:down`, xóa volume cục bộ của chính bạn, rồi chạy lại.

Không sửa migration đã được team áp dụng vào database chung. Thêm migration mới và mô tả ảnh hưởng cross-module trong PR. Tất cả ID ứng dụng là UUID; timestamp dùng timezone. Bảng daily metrics có khóa chính `(user_id, recorded_on)` và completions có khóa `(plan_id, activity_id, completed_on)` để chống dữ liệu trùng.

## Khởi tạo quy tắc cảnh báo

Khi backend chạy với `DATA_MODE=postgres`, sau bước Flyway, `InitialRuleImport` kiểm tra bảng `safety.rules` trong một giao dịch. Nếu bảng trống hoặc chỉ có dữ liệu giả lập, backend dùng luồng UC-16 để kiểm tra, tạo và gửi duyệt [12 quy tắc](../docs/safety/quy_tac_canh_bao.json). Maven đóng gói tệp JSON vào JAR khi build. Bước này chạy độc lập với `SEED_SYNTHETIC`.

- Các quy tắc mới có `is_synthetic=false`, `review_status=PENDING_REVIEW`, `is_active=false` và `source_verified_at=NULL`. Nếu một mục không hợp lệ, cả đợt nạp được hoàn tác.
- Nếu đã có ít nhất một quy tắc nghiệp vụ, backend bỏ qua cả đợt nạp. Dùng UC-16 để bổ sung những mục còn thiếu hoặc chỉnh sửa quy tắc được trả lại. Khởi động lại giữ nguyên UUID, nội dung và quyết định duyệt.
- Mỗi database mới tạo UUID riêng. Chuyên gia dùng `GET /api/v1/knowledge/reviews?subjectType=RULE` để lấy danh sách trên đúng môi trường và duyệt qua UC-17. UUID trong biên bản bàn giao ngày 11/12 chỉ áp dụng cho volume `se214demo_postgres_data`.

## Synthetic seed

Đặt `SEED_SYNTHETIC=true` khi chạy backend để nạp seed ngay sau migration (`system/SyntheticSeedRunner`). File seed dùng UUID cố định, `ON CONFLICT DO NOTHING`, không xóa hay cập nhật dữ liệu sẵn có. Chạy lại không nhân đôi bản ghi. Runner từ chối khi `APP_ENV=production`.

Tài khoản synthetic `@example.invalid` không có mật khẩu, không đăng nhập được. Admin bootstrap lấy từ `ADMIN_EMAIL`/`ADMIN_PASSWORD`, không nằm trong synthetic seed. URL `example.invalid` và địa chỉ cơ sở là hư cấu. Quy tắc y tế seed (`002_safety_rules.sql`) chỉ ở trạng thái nháp, chờ duyệt hoặc bị trả lại, không bao giờ `APPROVED`. Bộ quy tắc mẫu có `APPROVED` để kiểm thử UC-16 chỉ nằm trong `tests/backend/resources/safety/sample-rules.sql`. Nhắc nhở seed đang tắt. Không có dữ liệu bệnh nhân thật hoặc yêu cầu gửi tới dịch vụ ngoài.

Mặc định mock mode dùng public fixture tại `backend/src/main/knowledge/SyntheticKnowledgeSearch.java`, cùng ID với SQL seed. Private fixtures trong database không có public API để xem. Chọn `DATA_MODE=postgres` để thử read-only API với database đã seed.

## Verification

`mvn -f backend/pom.xml verify` chạy toàn bộ migration trên PostgreSQL nhúng (không cần Docker), seed hai lần và kiểm tra FK, dữ liệu không trùng, draft filtering và điều kiện dữ liệu; job CI `infra-smoke` chạy lại trên PostgreSQL 17 thật. Docker connectivity, backup/restore và quyền DB triển khai thật vẫn phải kiểm tra ở môi trường tương ứng. Bản khung chưa có automated backup/restore.
