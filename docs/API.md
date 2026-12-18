# API baseline

Base path: `/api/v1`. Contract dùng chung: `packages/contracts/src/index.ts`. Đây là API nền tảng, chưa phải bản hoàn thiện của các use case. Backend không lưu request body/prompt vào log.

Swagger UI: `/swagger-ui.html`; OpenAPI JSON: `/v3/api-docs`. Có thể tắt cả hai bằng `SWAGGER_ENABLED=false`.

Thành công: `{ "data": ..., "meta": { "status": "...", "total": 0 } }` (`meta` tùy route). Lỗi: `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`. `X-Request-ID` được server tạo. Dữ liệu JSON tối đa 32 KiB; giới hạn baseline 120 request/phút/IP.

Mã lỗi chung, mọi phản hồi lỗi đều là JSON dù client gửi `Accept` nào:

| HTTP | `code`                              | Khi nào                                           |
| ---- | ----------------------------------- | ------------------------------------------------- |
| 400  | `INVALID_REQUEST`                   | JSON hỏng, sai kiểu dữ liệu, thiếu tham số        |
| 400  | `INVALID_QUERY`                     | Từ khóa tìm kiếm không hợp lệ                     |
| 404  | `NOT_FOUND`                         | Không có route (kể cả `/error`)                   |
| 405  | `METHOD_NOT_ALLOWED`                | Sai phương thức                                   |
| 406  | `NOT_ACCEPTABLE`                    | Client chỉ nhận định dạng khác JSON               |
| 413  | `PAYLOAD_TOO_LARGE`                 | Body vượt 32 KiB                                  |
| 429  | `RATE_LIMITED`                      | Quá 120 request/phút từ một IP                    |
| 403  | `CSRF_INVALID`                      | Thiếu/sai CSRF token cho request thay đổi dữ liệu |
| 403  | `ACCESS_DENIED`                     | Request bị từ chối quyền                          |
| 500  | `INTERNAL_ERROR`                    | Lỗi chưa lường trước; tra log theo `requestId`    |
| 501  | `NOT_IMPLEMENTED`                   | Route đã dành chỗ, chưa có nghiệp vụ              |
| 401  | `SESSION_INVALID`                   | Access JWT thiếu/không hợp lệ/hết hạn             |
| 401  | `REFRESH_TOKEN_INVALID`             | Refresh token không hợp lệ/hết hạn/đã thu hồi     |
| 503  | `AUTH_NOT_CONFIGURED`               | Chế độ mock không có authentication provider      |
| 503  | `DATABASE_UNAVAILABLE`              | Không kết nối được PostgreSQL; thử lại sau        |
| 409  | `EMAIL_ALREADY_REGISTERED`          | Email đã được đăng ký                             |
| 409  | `OAUTH_IDENTITY_ALREADY_REGISTERED` | Tài khoản OAuth đã được đăng ký                   |

Lỗi 500 và 503 `DATABASE_UNAVAILABLE` được ghi log một dòng gồm `requestId`, phương thức, đường dẫn (không có query string), tên lớp ngoại lệ và vị trí trong code. Thông điệp của ngoại lệ không được ghi vì có thể chứa dữ liệu người dùng.

Hai trường hợp không qua khuôn lỗi trên vì bị chặn trước khi vào ứng dụng: URL mã hóa sai hoặc header quá dài (Tomcat trả trang 400 tối giản) và request có `Origin` không được phép (bộ lọc CORS trả 403 dạng văn bản).

## Các route đã chạy

| Method | Route                                                       | Kết quả                                                           |
| ------ | ----------------------------------------------------------- | ----------------------------------------------------------------- |
| GET    | `/healthz`                                                  | Trạng thái tiến trình, không phải kiểm tra readiness của DB/LLM   |
| GET    | `/api/v1/modules`                                           | Sáu module và 19 UC                                               |
| GET    | `/api/v1/{safety,knowledge,health,chat,accounts,lifestyle}` | Metadata module                                                   |
| GET    | `/api/v1/knowledge/articles?q=&topic=&limit=&offset=`       | Công khai, tìm và phân trang bài đã duyệt và xác minh             |
| GET    | `/api/v1/knowledge/articles/:id`                            | Công khai, nội dung bài, nguồn, ngày cập nhật và ngày xác minh    |
| GET    | `/api/v1/knowledge/facilities?q=&province=&specialty=`      | Công khai, tối đa 20 cơ sở khớp bộ lọc, có nguồn và ngày xác minh |
| GET    | `/api/v1/knowledge/facilities/:id`                          | Công khai, chi tiết một cơ sở có nguồn và ngày xác minh           |

`q` là một chuỗi tối đa 200 ký tự, không chứa ký tự điều khiển (tab, xuống dòng, NUL…); sai thì trả 400 `INVALID_QUERY`. Danh sách và search metadata không chứa private user data. Fixture `[TEST]` chỉ dành kiểm thử; không trộn fixture vào kho kiến thức y tế thật.

Khi tìm bài viết, `topic` khớp toàn bộ tên chủ đề và không phân biệt hoa thường. `limit` từ 1 đến 20, mặc định 20. `offset` tính từ 0, mặc định 0. `meta.total` là số bài khớp bộ lọc trước khi phân trang. `meta.totalPages` bằng 0 nếu không có bài khớp. Danh sách chỉ trả tóm tắt và metadata. API chi tiết trả 404 cho ID không hợp lệ, bài không tồn tại hoặc bài chưa đủ điều kiện công bố.

Giao diện UC-10 hiển thị trường `content` theo Markdown cơ bản (tiêu đề, đoạn văn, danh sách, nhấn mạnh và liên kết). Văn bản thuần vẫn hiển thị được và giữ xuống dòng; JSON API tiếp tục dùng chuỗi `content`, không đổi schema. HTML thô trong nội dung được bỏ qua, không thực thi. Tiêu đề Markdown cấp 1 được hiển thị ở cấp 2 để tiêu đề trang là `h1` duy nhất. Nguồn, ngày cập nhật và ngày xác minh lấy từ các trường API tương ứng, không suy ra từ nội dung Markdown.

API danh sách và chi tiết UC-10 luôn trả `isSynthetic: boolean` trên mỗi bài (`ArticleSummary`/`ArticleDetail`), ánh xạ trực tiếp từ `knowledge.articles.is_synthetic`; chế độ mock trả `true`. Cờ này độc lập với tiêu đề và `meta.status`.

Trên danh sách và chi tiết UC-10, `isSynthetic=true`, `meta.status=SYNTHETIC_DATA` hoặc tiêu đề chứa `[TEST]` đều hiển thị nhãn “Dữ liệu thử nghiệm tổng hợp · [TEST]”. Với `DATABASE_RESULTS`, chỉ bài có `isSynthetic=false` và không có `[TEST]` hiển thị nhãn “Bài viết đã duyệt”; không dùng chế độ database để bỏ nhãn thử nghiệm. Khi thiếu hoặc chưa nhận diện được `meta.status`, vẫn giữ nhãn thử nghiệm theo cờ hoặc tiêu đề, nhưng không tự gắn nhãn đã duyệt cho bài khác. Cả hai màn hình hiển thị nguồn, ngày cập nhật và ngày xác minh từ API; ngày xác minh không hợp lệ hiển thị “Chưa có ngày xác minh”, không lấy ngày cập nhật thay thế. Điều kiện công bố bài ở backend giữ nguyên.

### Tra cứu cơ sở y tế (UC-11)

`GET /api/v1/knowledge/facilities` nhận ba tham số tùy chọn:

- `q`: chuỗi con trong tên cơ sở, không phân biệt hoa thường; `%` và `_` được hiểu đúng như ký tự.
- `province`: khớp toàn bộ tên tỉnh/thành, không phân biệt hoa thường.
- `specialty`: khớp toàn bộ một tên trong danh sách chuyên khoa của cơ sở, không phân biệt hoa thường.

Mỗi tham số dài tối đa 200 ký tự và được bỏ khoảng trắng đầu/cuối. Khi đã truyền, `province` và `specialty` không được rỗng. Các bộ lọc kết hợp bằng AND; tham số sai trả 400 `INVALID_QUERY`. Danh sách sắp theo tên rồi ID, tối đa 20 cơ sở; `meta.total` là số cơ sở trả về, không phải tổng của cả danh mục.

Giao diện UC-11 lấy lựa chọn tỉnh/thành và chuyên khoa từ các cơ sở API đã trả về, giữ lại những lựa chọn đã gặp khi tìm kiếm; đây không phải danh mục đầy đủ. API chưa có cờ hoặc ngưỡng xác định thông tin đã cũ, nên giao diện chỉ hiển thị `source.verifiedAt`, chưa tự gắn nhãn “Thông tin đã cũ”.

`GET /api/v1/knowledge/facilities/:id` nhận UUID. ID sai định dạng, cơ sở không tồn tại, thiếu tên hoặc URL nguồn, hoặc chưa có ngày xác minh đều trả cùng một 404 `NOT_FOUND` (`Không tìm thấy cơ sở y tế.`). Danh sách và chi tiết dùng chung kiểu `FacilitySummary`; chi tiết có `meta.status` nhưng không có `meta.total`. Cả hai bỏ qua cơ sở thiếu nguồn hoặc ngày xác minh; dữ liệu không do LLM tạo ra.

Safety Gate (M1) dùng cùng giao diện Java `knowledge.api.KnowledgeSearch`: `facilities(FacilityFilter)` và `facility(UUID)`, với cùng điều kiện nguồn và ngày xác minh như API công khai. Lỗi cơ sở dữ liệu được ném lên bên gọi, không biến thành danh sách rỗng. `specialty` là tên chuyên khoa trong danh mục, không phải `SafetyDecision.specialtyIds`; M1 cần ánh xạ ID sang tên danh mục trước khi tra cứu. Việc nối vào luồng Safety Gate thuộc M1.

## Đăng ký và xác thực tài khoản

`POST /accounts/register` (email/mật khẩu) bắt đầu quy trình đăng ký và gửi OTP qua SMTP; trả 202, chưa tạo account. `POST /accounts/register/verify` nhận email và OTP, chỉ tạo account/role/consent sau khi xác minh; mã có hiệu lực 10 phút, tối đa 5 lần nhập sai. `POST /accounts/register/resend` gửi mã mới sau cooldown 60 giây. OTP chỉ dùng cho email/mật khẩu, được lưu dạng HMAC hash và secret `EMAIL_OTP_HASH_SECRET` phải có ít nhất 32 byte. SMTP dùng `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_AUTH`, `SMTP_STARTTLS`, `MAIL_FROM`.

`POST /accounts/login` chỉ nhận email/password local. `POST /accounts/oauth` nhận provider/token OAuth; identity đã tồn tại thì đăng nhập, còn identity mới phải kèm consent hợp lệ, được tạo thành tài khoản OAuth riêng và đăng nhập ngay. OAuth và local là hai phương thức độc lập, không có API liên kết tài khoản. Nếu email của OAuth đã thuộc local account, trả 409 `EMAIL_ALREADY_REGISTERED`, không tự liên kết.

Lời gọi xác minh OAuth retry tối đa một lần cho lỗi mạng hoặc HTTP 408/429/5xx; `Retry-After` được tôn trọng tối đa 2 giây. Token không hợp lệ và các lỗi 4xx khác không được retry.

`GET /accounts/oauth/config` công khai hai giá trị client được phép dùng ở trình duyệt (`googleClientId`, `facebookAppId`); chỉ trả client đã cấu hình trong `DATA_MODE=postgres`, và Facebook chỉ khả dụng khi cả app ID lẫn app secret phía máy chủ được đặt. Không bao giờ trả Facebook app secret.

Đăng nhập thành công đặt access JWT (tối đa 15 phút) và refresh token (tối đa 8 giờ) vào cookie HttpOnly; `POST /accounts/refresh` xoay refresh token. Thời hạn refresh token là 8 giờ tuyệt đối; access JWT không sống quá refresh token. `POST /accounts/logout` thu hồi refresh token và xóa cookie, nhưng access JWT đã cấp còn hiệu lực đến khi hết hạn (tối đa 15 phút). Cần `AUTH_TOKEN_SECRET` tối thiểu 32 byte. Cấu hình OAuth qua `GOOGLE_CLIENT_ID`, `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`; nếu thiếu, provider tương ứng không khả dụng.

Authentication dùng Spring Security stateless Resource Server: access JWT được xác minh từ cookie `HA_ACCESS`; ở `DATA_MODE=postgres`, mỗi request riêng tư kiểm tra tài khoản đang hoạt động và nạp quyền hiện hành từ database. Do trình duyệt tự gửi cookie, trước các request thay đổi dữ liệu hãy gọi `GET /api/v1/csrf`, rồi gửi giá trị `data.token` trong header `X-XSRF-TOKEN`; server cũng đặt cookie `XSRF-TOKEN`. Quy tắc này áp dụng cả đăng nhập, đăng ký, refresh và logout. Trong `DATA_MODE=mock`, route cần đăng nhập trả 503 `AUTH_NOT_CONFIGURED`.

`POST /accounts/forgot-password` trả cùng thông báo dù email không tồn tại, là tài khoản OAuth-only hay tài khoản local; chỉ local account có mật khẩu mới được gửi mã khôi phục. `POST /accounts/reset-password` nhận email, code và newPassword; mã 6 số hết hạn sau 10 phút, tối đa 5 lần thử, chỉ dùng một lần. Login local sai 5 lần trong 15 phút tạm khóa tài khoản 15 phút.

`GET /accounts/me/session` yêu cầu đăng nhập và trả role hiện tại cùng phiên bản điều khoản đang cấu hình và trạng thái chấp nhận của chính tài khoản. Frontend dùng trạng thái này để điều hướng theo role và yêu cầu chấp nhận lại khi phiên bản điều khoản thay đổi.

### UC-03 – Quản lý tài khoản cá nhân

- `GET /accounts/me` trả email, họ tên hiển thị, số điện thoại và URL ảnh đại diện của tài khoản hiện tại. `PUT /accounts/me` nhận `{ "displayName", "phoneNumber", "avatarUrl" }`; gửi `null` hoặc chuỗi rỗng cho số điện thoại/ảnh để xóa thông tin đó. URL ảnh chỉ chấp nhận HTTPS.
- `POST /accounts/me/change-password` nhận `{ "currentPassword", "newPassword" }`; yêu cầu mật khẩu hiện tại, mật khẩu mới từ 8 đến 72 byte UTF-8. Tài khoản OAuth-only chưa có mật khẩu không thể đổi qua API này. Khi đổi thành công, mọi refresh token bị thu hồi.
- `POST /accounts/me/deletion-request` yêu cầu mã xác nhận qua email hiện đăng ký. Mã 6 số có hiệu lực 10 phút, tối đa 5 lần nhập sai, cooldown gửi lại 60 giây; mã chỉ lưu dưới dạng HMAC hash.
- `POST /accounts/confirm-deletion` nhận `{ "code" }`, bắt buộc access JWT và CSRF. Mã hợp lệ xóa user cùng dữ liệu cá nhân liên quan trong một transaction và xóa cookie phiên. Reviewer ID và actor ID trong audit được ẩn danh để giữ lịch sử; mã sai/hết hạn không xóa tài khoản.
- ID tài khoản luôn lấy từ `sub` của JWT, không nhận từ request. JWT của tài khoản đã xóa hoặc bị khóa bị từ chối ngay.

- `POST /accounts/me/consent` yêu cầu phiên đăng nhập và CSRF; ghi nhận consent cho chính chủ JWT. Body cần `termsAccepted`, `healthDataProcessingAccepted`, `nonDiagnosticAcknowledged`, `adultConfirmed` đều `true` và `termsVersion` hiện hành. API idempotent; tài khoản do admin tạo không được tự động cấp consent.

Các route riêng tư yêu cầu `HA_ACCESS`, xác minh chữ ký, issuer và hạn JWT qua Spring Security; thiếu/không hợp lệ trả 401 `SESSION_INVALID`. Refresh/logout kiểm tra trạng thái refresh token trong database. Header `Authorization`, `X-User-ID` và `X-Role` không thay thế cookie xác thực.

### UC-18 – Quản lý người dùng và phân quyền

Vai trò/permission hệ thống khởi tạo theo ma trận:

| Vai trò          | Permission                                                                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GUEST`          | `KNOWLEDGE_SEARCH`, `ACCOUNT_REGISTER`                                                                                                                                             |
| `USER`           | `KNOWLEDGE_SEARCH`, `ACCOUNT_LOGIN`, `ACCOUNT_SELF_MANAGE`                                                                                                                         |
| `CONTENT_EXPERT` | `KNOWLEDGE_SEARCH`, `ACCOUNT_LOGIN`, `ACCOUNT_SELF_MANAGE`, `CONTENT_MANAGE`, `CONTENT_REVIEW`, `SAFETY_RULE_MANAGE`                                                               |
| `ADMIN`          | `KNOWLEDGE_SEARCH`, `ACCOUNT_LOGIN`, `ACCOUNT_SELF_MANAGE`, `CONTENT_MANAGE`, `USER_MANAGE`, `CONTENT_EXPERT_ROLE_MANAGE`, `ADMIN_ROLE_MANAGE`, `SYSTEM_STATS_VIEW`, `RBAC_MANAGE` |

Khách không cần tài khoản để tra cứu; đăng ký luôn tạo `USER`. Role/permission hệ thống có thể xem, role/permission do admin tạo có thể quản lý qua API. UC-18 kiểm tra quyền quản lý qua authorities hiện hành từ database.

Admin bootstrap mặc định tắt; đặt `ADMIN_BOOTSTRAP_ENABLED=true` để khởi tạo admin từ `ADMIN_EMAIL` và `ADMIN_PASSWORD` (12–72 byte UTF-8); không có mật khẩu mặc định trong source. Nếu bật bootstrap và email đã thuộc tài khoản không phải admin đang hoạt động, ứng dụng dừng thay vì tự cấp quyền. Mỗi request JWT nạp authorities hiện hành từ database vào `SecurityContextHolder`: role có dạng `ROLE_<key>`, permission có dạng `PERM_<key>`. Thu hồi role ảnh hưởng request kế tiếp; khóa tài khoản từ chối access JWT và refresh token hiện có. Các route user yêu cầu `PERM_USER_MANAGE`; sửa role/trạng thái tài khoản có role `ADMIN` cần `PERM_ADMIN_ROLE_MANAGE`, còn thay đổi role `CONTENT_EXPERT` cần `PERM_CONTENT_EXPERT_ROLE_MANAGE`; quản lý role/permission và audit yêu cầu `PERM_RBAC_MANAGE`. Admin không mặc nhiên có `PERM_CONTENT_REVIEW`, nên không được xem hàng đợi duyệt/phản hồi hoặc quyết định duyệt chỉ vì có `CONTENT_MANAGE`. Các API dữ liệu cá nhân vẫn giới hạn theo chủ thể JWT. Role không thể tự thu hồi vai trò ADMIN của chính mình hoặc xóa/khóa admin cuối cùng; không thể xóa role đang được gán, permission đang được dùng, role/permission hệ thống, hoặc sửa permission của role ADMIN.

| Method       | Route                                                            | Body / kết quả                                                             |
| ------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| GET          | `/accounts/users?q=&status=&role=&page=&size=`                   | Tìm theo email/tên, lọc trạng thái/vai trò, phân trang tối đa 100          |
| POST         | `/accounts/users`                                                | Tạo tài khoản local `{email,displayName,password}`; tự gán `USER`, trả 201 |
| PATCH        | `/accounts/users/{id}/status`                                    | `{"status":"LOCKED"}` hoặc `ACTIVE`; khóa sẽ thu hồi refresh token         |
| PUT          | `/accounts/users/{id}/roles`                                     | `{"roles":["USER","CONTENT_EXPERT"]}` thay toàn bộ vai trò                 |
| GET/POST     | `/accounts/roles`                                                | Liệt kê hoặc tạo role `{key,name,description,permissions}`                 |
| PATCH/DELETE | `/accounts/roles/{key}`                                          | Cập nhật tên/mô tả hoặc xóa role không còn được gán                        |
| PUT          | `/accounts/roles/{key}/permissions`                              | `{"permissions":["CONTENT_MANAGE"]}` thay toàn bộ permission               |
| GET/POST     | `/accounts/permissions`                                          | Liệt kê hoặc tạo permission `{key,name,description}`                       |
| PATCH/DELETE | `/accounts/permissions/{key}`                                    | Cập nhật hoặc xóa permission chưa được gán                                 |
| GET          | `/accounts/audit-logs?action=&targetType=&targetId=&page=&size=` | Nhật ký thao tác quản trị, lọc và phân trang                               |

Tất cả route UC-18 yêu cầu authority tương ứng (mặc định chỉ ADMIN có các permission quản trị); request ghi cần CSRF như các route cookie-auth khác. Tài khoản do admin tạo nhận trạng thái `ACTIVE` và role `USER`; không tự ghi nhận consent, mật khẩu được băm BCrypt và không xuất hiện trong response/log. `GET /accounts/users` chỉ trả email, tên hiển thị, trạng thái, vai trò và ngày tạo, không trả hồ sơ sức khỏe/hội thoại. Audit log ghi actor, thao tác, đối tượng, thay đổi trước/sau và thời điểm; không lưu mật khẩu, token hay body request. Lỗi đầu vào trả 400, tài khoản/role/permission không có trả 404, thiếu quyền trả `403 ACCESS_DENIED`; xung đột bảo vệ dữ liệu trả 409.

| Module | Routes sau `/api/v1`                                                                                                                                                                                                                        | Quyền cần thực hiện                                                                                                                                                                                                                          |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1     | POST `/safety/evaluate`; GET/POST `/safety/rules`; GET/PATCH `/safety/rules/:id`; POST `/safety/rules/:id/submit`                                                                                                                           | Cần `PERM_SAFETY_RULE_MANAGE` (CONTENT_EXPERT). `/evaluate` nhận duy nhất `{"facts":["chest_pain"]}` (1–100 mã hợp lệ), trả `data: SafetyDecision` hoặc HTTP 400 (`INVALID_SAFETY_FACTS`). Tạo/sửa quy tắc trả HTTP 400 (`UNKNOWN_SAFETY_FACT`) nếu `conditions.all`, `conditions.any` hoặc `requiredFields` chứa mã không có trong từ điển fact dùng chung. |
| M2     | UC-15: GET `/knowledge/authoring/{articles,templates}[/:id]`; POST `/knowledge/{articles,templates}`; PATCH/DELETE `/knowledge/{articles,templates}/:id`; POST `/knowledge/{articles,templates}/:id/submit`                                 | `PERM_CONTENT_MANAGE` (CONTENT_EXPERT và ADMIN)                                                                                                                                                                                              |
| M2     | GET `/knowledge/reviews`, `/knowledge/reviews/:id?subjectType=`; POST `/knowledge/reviews/:id/decision`; GET `/knowledge/feedback`; PATCH `/knowledge/feedback/:id`; GET, POST `/knowledge/agent-checks`; GET `/knowledge/agent-checks/:id` | `PERM_CONTENT_REVIEW` (CONTENT_EXPERT; ADMIN không mặc nhiên có)                                                                                                                                                                             |
| M3     | GET/PUT/DELETE `/health/profile`; GET `/health/metrics`; PUT/DELETE `/health/metrics/:date`                                                                                                                                                 | Dữ liệu của chính người dùng, consent                                                                                                                                                                                                        |
| M3     | GET `/health/statistics`                                                                                                                                                                                                                    | `PERM_SYSTEM_STATS_VIEW` (ADMIN)                                                                                                                                                                                                             |
| M4     | POST `/chat/messages`; GET `/chat/sessions`; GET `/chat/sessions/:id/messages`; DELETE `/chat/sessions/:id`; POST `/chat/messages/:id/feedback`                                                                                             | `PERM_ACCOUNT_SELF_MANAGE`; dữ liệu theo chủ phiên; gửi chat cần consent, chia sẻ feedback là opt-in                                                                                                                                         |
| M5     | POST `/accounts/logout`; GET/PUT `/accounts/me`; POST `/accounts/me/change-password`; POST `/accounts/me/deletion-request`; POST `/accounts/me/consent`; POST `/accounts/confirm-deletion`                                                  | `PERM_ACCOUNT_SELF_MANAGE`; consent do chính chủ xác nhận; xóa cần email                                                                                                                                                                     |
| M5     | GET/POST/PATCH `/accounts/users`; PUT `/accounts/users/:id/roles`; CRUD `/accounts/roles`, `/accounts/permissions`; GET `/accounts/audit-logs`                                                                                              | `PERM_USER_MANAGE` hoặc `PERM_RBAC_MANAGE`; không lộ hồ sơ/hội thoại                                                                                                                                                                         |
| M6     | GET `/lifestyle/templates`; GET/PUT `/lifestyle/plan`; PUT/DELETE `/lifestyle/completions/:activityId/:date`; GET/POST `/lifestyle/reminders`; PATCH/DELETE `/lifestyle/reminders/:id`                                                      | `PERM_ACCOUNT_SELF_MANAGE`; dữ liệu theo chủ tài khoản, bắt buộc consent (trừ xem, tắt và xóa nhắc); template đã duyệt                                                                                                                       |

### M2 – UC-15 Quản lý bài viết và mẫu kế hoạch

Mọi route cần đăng nhập, CSRF và `PERM_CONTENT_MANAGE` (CONTENT_EXPERT, ADMIN); người tạo, sửa và gửi duyệt lấy từ access token, không lấy từ body hay header. `DATA_MODE=mock` trả `503 AUTH_NOT_CONFIGURED`. Không route nào duyệt hay công bố nội dung: bản mới hoặc vừa sửa luôn `DRAFT` và không có ngày xác minh; tra cứu công khai (UC-10) chỉ thấy bài `APPROVED` có `verifiedAt`.

| Method | Route sau `/api/v1/knowledge`                         | Kết quả                                                                                                                |
| ------ | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| GET    | `/authoring/articles`, `/authoring/templates`         | Mọi trạng thái, mới tạo trước; `meta.total`                                                                            |
| GET    | `/authoring/articles/:id`, `/authoring/templates/:id` | Nội dung và metadata biên tập                                                                                          |
| POST   | `/articles`, `/templates`                             | Tạo bản `DRAFT`, trả `201`                                                                                             |
| PATCH  | `/articles/:id`, `/templates/:id`                     | Bài viết: sửa `DRAFT`/`RETURNED`/`APPROVED`; mẫu: chỉ `DRAFT`/`RETURNED`. Lưu thành công đưa về `DRAFT`, tăng `revision` |
| DELETE | `/articles/:id`, `/templates/:id`                     | Xóa bản `DRAFT`/`RETURNED`, trả `204`                                                                                  |
| POST   | `/articles/:id/submit`, `/templates/:id/submit`       | Kiểm tra lại toàn bộ nội dung đang lưu rồi chuyển `DRAFT`/`RETURNED` → `PENDING_REVIEW` cho UC-17; body rỗng hoặc `{}` |

Bài viết: `title` (1–300 ký tự), `topic` (1–200), `content` (1–30 000), `sourceName` (1–200), `sourceUrl` (HTTP/HTTPS, tối đa 2000, không chứa tài khoản/mật khẩu); tùy chọn `sourceUpdatedAt` (`YYYY-MM-DD`, timestamp ISO có múi giờ, hoặc `null`) và `copyrightNotes` (tối đa 3000).

Mẫu kế hoạch dùng đúng các trường M6 đọc cho UC-12, cộng phần biên tập: `title` (1–300), `goal` (một mục tiêu M6 nhận: `SLEEP`, `MAINTAIN`, `GAIN`, `LOSE`), `summary` (tùy chọn, tối đa 3000), `activities` (1–100, mỗi hoạt động `{id, title, description?}`: `id` 1–100 ký tự và không trùng sau trim, `title` 1–300, `description` tùy chọn tối đa 2000), `durationDays` (số nguyên 1–365), `notSuitableFor` và `excludedAllergens` (tối đa 50 mục, mỗi mục 1–200), `requiresProfile` (mặc định `false`), `applicability` (điều kiện áp dụng, 1–3000), `advisory` (lời nhắc hỏi ý kiến nhân viên y tế, 1–3000) và nguồn như bài viết.

Response trả cả trường nội dung lẫn `id`, `reviewStatus`, `verifiedAt`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt`, `revision`, `submittedAt`, `submittedBy`. Trường ngoài danh sách trên (kể cả `reviewStatus`, `verifiedAt`, `revision`, tên cột snake_case của `db_row`) và giá trị sai đều trả `400 INVALID_INPUT`; PATCH rỗng cũng vậy. PATCH ghép các trường gửi lên vào bản đang lưu rồi kiểm tra toàn bộ, nên mẫu tạo trước UC-15 (thiếu nguồn, thời lượng, điều kiện áp dụng) phải được bổ sung đủ mới sửa hay gửi duyệt được. ID sai hoặc không có trả `404 NOT_FOUND`. Bài viết `PENDING_REVIEW`/`RETIRED` không được sửa; mẫu `PENDING_REVIEW`/`APPROVED`/`RETIRED` không được sửa; cả hai loại chỉ xóa được `DRAFT`/`RETURNED`, ngoài ra trả `409 CONTENT_NOT_EDITABLE`. Gửi duyệt trực tiếp bản `PENDING_REVIEW`/`APPROVED`/`RETIRED` trả `409 CONTENT_NOT_SUBMITTABLE`. Mỗi lần ghi kiểm tra `revision` trong cùng câu lệnh: nếu nội dung vừa bị người khác sửa thì trả `409 CONTENT_CHANGED` thay vì gửi duyệt bản chưa được kiểm tra. Mẫu đang được một lộ trình (`lifestyle.plans`) dùng trả `409 TEMPLATE_IN_USE` khi xóa.

**Sửa bài đã duyệt (#45 bổ sung, Giang chốt ngày 13/12/2026):** giữ cùng ID, không tạo phiên bản nháp riêng. GET để mở form không đổi trạng thái. Chỉ khi PATCH hợp lệ lưu thành công mới chuyển `APPROVED` → `DRAFT`, xóa `verifiedAt`, `submittedAt`, `submittedBy`, tăng `revision`, cập nhật người/thời điểm sửa; giữ `createdBy`/`createdAt`. Bài bị ẩn khỏi UC-10 và RAG cho tới khi gửi duyệt và được UC-17 duyệt lại. PATCH lỗi hoặc xung đột không thay bài công khai. Mỗi lần PATCH bài viết thành công (kể cả Nháp/Trả lại hoặc body chứa giá trị không đổi) chuyển toàn bộ chunk hiện có của bài sang `RETIRED`, `rag_eligible=false` trong cùng câu lệnh SQL với cập nhật bài; lỗi cập nhật chunk rollback cả bài. Chunk cũ không tự bật lại khi duyệt lại bài, không được duyệt lại tại queue CHUNK; dữ liệu chunk mới cần được nạp/rà soát riêng theo luồng M7/UC-17 hiện có. Không thay cơ chế nạp/chia chunk trong phần sửa bài này.

Dữ liệu crawler của M7 (`db_row`, snake_case) không phải body API: các cột mới có giá trị mặc định nên lệnh nạp hiện có vẫn chạy, bài nạp vào là `DRAFT`, `createdBy = null`, không có ngày xác minh (`fetched_at` không phải ngày xác minh). M6 đọc mẫu `APPROVED` trực tiếp từ `lifestyle.templates` như trước.

### M2 – UC-17 Hàng đợi và quyết định duyệt (phase 2 của #58)

`GET /knowledge/reviews?subjectType=&limit=&offset=`, `GET /knowledge/reviews/:id?subjectType=` và `POST /knowledge/reviews/:id/decision` đã triển khai cho ARTICLE/TEMPLATE/RULE/CHUNK (CHUNK là đoạn tài liệu M7 đã nạp; `DRAFT` cũng nằm trong hàng đợi vì không có tác giả gửi duyệt). Cần `PERM_CONTENT_REVIEW`; request ghi cần CSRF. Actor lấy từ phiên; body quyết định `{subjectType, decision, version, note?}`, trả lại bắt buộc lý do. Token version do server cấp, kiểm tra sau khi khóa mục; event và handler thay trạng thái cùng commit/rollback. Nội dung đã thay đổi trả 409 `REVIEW_SUBJECT_CHANGED`, đã có quyết định trả 409 `REVIEW_ALREADY_DECIDED`, không tạo event trùng.

Chi tiết bộ lọc, phân trang, DTO và mã lỗi trong [UC17_REVIEW_CONTRACT.md](UC17_REVIEW_CONTRACT.md). Kiểu dùng chung ở `packages/contracts/src/knowledge-review.ts`, Java `knowledge.review.ReviewContracts`. Agent checks và giao diện #124 chưa triển khai. M1 cung cấp reader/handler riêng qua interface chung, không có queue duyệt riêng.

### M2 – UC-17 Phản hồi AI ẩn danh (phase 3 của #58)

Nguyên nhân và hành động xử lý được ghi bằng `note`; `reason` vẫn là lý do người gửi. PATCH không nhận `errorCategory` (trường này thuộc kiểm định agent). Quyết định giữ contract và bằng chứng kiểm thử phase 5: [báo cáo UC-17 backend](reviews/uc17-backend-phase5-2026-12-07.md).

`GET /knowledge/feedback?reason=&from=&to=&status=&limit=&offset=` đã triển khai, mặc định chỉ `OPEN`; muốn xem đã xử lý truyền `status=RESOLVED`. Bộ lọc kết hợp AND, lý do khớp toàn bộ; from bao gồm mốc đầu/to không bao gồm mốc cuối (timestamp ISO có múi giờ, năm 0001–9999). `limit` mặc định 20, tối đa 100; `meta.total` đếm toàn bộ kết quả khớp. Chỉ trả snapshot opt-in từ `chat.api.AnonymousFeedbackQuery`, che email/số điện thoại (cả lý do, ghi chú và hỏi–đáp); khi gửi phản hồi, lý do tối đa 200 ký tự và ghi chú tối đa 3000 ký tự; không trả user/session/message ID hay lịch sử.

`PATCH /knowledge/feedback/:id` nhận `{status:"RESOLVED", note:"Ghi chú hành động"}`, cần CSRF và `PERM_CONTENT_REVIEW` như GET. Ghi chú bắt buộc, trim, không NUL, tối đa 3000 ký tự trước/sau khi che email/số điện thoại. M4 khóa/cập nhật snapshot qua `AnonymousFeedbackResolution`, M2 lưu `review_events` trong cùng transaction. Trả `{feedback,event}` sau commit; actor/thời điểm do server ghi, không nhận từ body. Thiếu phản hồi trả 404, đã xử lý trả 409 `FEEDBACK_ALREADY_RESOLVED`; lỗi ghi rollback cả hai bên. Ghi chú hành động không ghi đè ghi chú người gửi; chi tiết contract xem [UC17_REVIEW_CONTRACT.md](UC17_REVIEW_CONTRACT.md).

### M2 – UC-17 Kiểm định thủ công kết quả agent (phase 4 của #58)

`POST /knowledge/agent-checks` ghi một lượt kiểm định (`question`, `answer`, `references`, `verdict`, `note`, `errorCategory`), trả 201; `GET /knowledge/agent-checks?verdict=&errorCategory=&from=&to=&limit=&offset=` và `GET /knowledge/agent-checks/:id` đọc lại. Cần `PERM_CONTENT_REVIEW`; POST cần CSRF. Người kiểm định và thời điểm do server ghi. Không có sửa/xóa, không gọi LLM. Giới hạn từng trường xem [UC17_REVIEW_CONTRACT.md](UC17_REVIEW_CONTRACT.md).

### M3 – UC-04 Quản lý hồ sơ sức khỏe

| Route                    | Hành vi                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET `/health/profile`    | Hồ sơ của chính người dùng: chiều cao, cân nặng mới nhất, tuổi, giới tính, dị ứng và BMI. Chưa có hồ sơ: các trường `null`, dị ứng rỗng, `bmi = null` (A2)                                 |
| PUT `/health/profile`    | Thay toàn bộ hồ sơ (idempotent: gửi lặp không tạo bản ghi trùng). Ghi cân nặng vào `health.daily_metrics` của hôm nay (giờ Việt Nam), giữ nguyên số giờ ngủ đã có. Trả hồ sơ đọc lại từ DB |
| DELETE `/health/profile` | Xóa hồ sơ của chính người dùng; dữ liệu theo dõi hằng ngày (UC-05) được giữ. Không cần consent để người dùng đã rút đồng ý vẫn xóa được                                                    |

Body PUT: `heightCm` (số, 50–250), `weightKg` (số, 20–300), `age` (số nguyên, 18–120), `sex` (`FEMALE`, `MALE`, `OTHER`, `UNSPECIFIED`) đều bắt buộc; `foodAllergies` tùy chọn (tối đa 20 mục, mỗi mục 1–50 ký tự; được cắt khoảng trắng, đổi chữ thường và bỏ trùng). Đọc và lưu cần consent xử lý dữ liệu sức khỏe mới nhất (A1). Kiểu dữ liệu: `HealthProfile`, `HealthProfileInput` trong `packages/contracts`.

Lỗi: 403 `HEALTH_CONSENT_REQUIRED` (A1), 400 `HEALTH_PROFILE_INVALID` (A3: thông báo nêu tên từng trường sai hoặc thiếu, không lặp lại giá trị), 500 `HEALTH_PROFILE_SAVE_FAILED` (A4: ghi trong một transaction nên hồ sơ cũ còn nguyên, thử lại được), 503 `HEALTH_UNAVAILABLE` (chế độ không có cơ sở dữ liệu).

### M3 – UC-05 Ghi nhận và xem thống kê chỉ số

| Route                           | Hành vi                                                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET `/health/metrics`           | Chỉ số của chính người dùng trong một khoảng, kèm thống kê và nhận xét. Tham số tùy chọn: `period` = `week` (7 ngày) hoặc `month` (30 ngày), mặc định `week`; `to` = ngày kết thúc `yyyy-MM-dd`, mặc định hôm nay, không ở tương lai |
| PUT `/health/metrics/{date}`    | Tạo hoặc cập nhật chỉ số của ngày `{date}` (`yyyy-MM-dd`, không ở tương lai). Mỗi ngày một bản ghi, gửi lặp không tạo trùng. Chỉ số không gửi (hoặc `null`) giữ giá trị cũ, kể cả cân nặng do UC-04 ghi                              |
| DELETE `/health/metrics/{date}` | Xóa bản ghi của ngày đó; xóa ngày không có bản ghi vẫn trả 200. Không cần consent để người dùng đã rút đồng ý vẫn xóa được                                                                                                           |

Body PUT: `weightKg` (số, 20–300 kg) và/hoặc `sleepHours` (số, 0–24 giờ); cần ít nhất một. Đọc và lưu cần consent xử lý dữ liệu sức khỏe.

Kết quả GET: `points` (chỉ các ngày có bản ghi, cũ trước), `units` (`kg`, `giờ`), `insightsStatus`, `summary`, `insights`, `message`.

- `OK`: `summary` (cân nặng: số lần ghi, trung bình, nhỏ nhất, lớn nhất, đầu, cuối, thay đổi; giờ ngủ: số lần ghi, trung bình, nhỏ nhất, lớn nhất) và `insights` (mỗi nhận xét có `code`, `severity` là `WARNING` hoặc `INFO`, `symbol` và `message` bằng chữ) do `services/stats` tính theo ngưỡng cấu hình được. Nhận xét không phải chẩn đoán.
- `NO_DATA`: khoảng không có dữ liệu (A4), `points` rỗng, không có nhận xét xu hướng.
- `UNAVAILABLE`: chưa tạo được nhận xét (A5) nhưng `points` vẫn có để vẽ biểu đồ; người dùng thử lại bằng cách gọi lại.

Backend đọc các ngày của chính người dùng rồi gửi `POST /v1/metrics/trends` sang `services/stats` (chỉ ngày, cân nặng, giờ ngủ; không gửi mã người dùng). Xem `services/stats/README.md`.

Lỗi: 403 `HEALTH_CONSENT_REQUIRED`, 400 `HEALTH_METRICS_INVALID` (nêu tên trường sai, không lặp lại giá trị), 500 `HEALTH_METRICS_SAVE_FAILED`, `HEALTH_METRICS_READ_FAILED` hoặc `HEALTH_METRICS_DELETE_FAILED` (thử lại được, dữ liệu cũ giữ nguyên), 503 `HEALTH_UNAVAILABLE` (chế độ không có cơ sở dữ liệu). Kiểu dữ liệu: `HealthMetricPoint`, `HealthMetricInput`, `HealthMetricsView` trong `packages/contracts`.

### M3 – UC-19 Xem thống kê hệ thống

| Route                    | Hành vi                                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/health/statistics` | Chỉ vai trò có `PERM_SYSTEM_STATS_VIEW` (ADMIN). Số tài khoản mới, lượt truy cập, lượt tương tác chatbot theo từng ngày và tổng trong khoảng `from`–`to` (`yyyy-MM-dd`) |

- Không gửi `from`/`to`: 30 ngày gần nhất tính tới hôm nay (`HEALTH_STATS_DEFAULT_DAYS`). Ngày tính theo múi giờ `HEALTH_STATS_ZONE` (mặc định `Asia/Ho_Chi_Minh`). Khoảng rộng nhất `HEALTH_STATS_MAX_DAYS` (mặc định 366) ngày.
- `data`: `from`, `to`, `timezone`, `hasData`, `totals` (`newAccounts`, `visits`, `chatInteractions`), `series` (mỗi ngày trong khoảng một phần tử, ngày không có sự kiện là 0), `metrics` (`key`, `label`, `unit` cho chú thích và trục biểu đồ), `message` (A3: khi `hasData = false`, ví dụ "Không có dữ liệu trong khoảng thời gian đã chọn.").
- Chỉ có số đếm tổng hợp: không có người dùng, email, nội dung hội thoại hay chỉ số sức khỏe (M-11).
- Nguồn số liệu (SCRUM-51): bảng `health.usage_events` (chỉ có loại và thời điểm). Mỗi phản hồi thành công của route cấu hình trong `app.health.statistics.event-routes` là một sự kiện: `POST /accounts/register/verify` 201 → tài khoản mới; `POST /accounts/login` và `POST /accounts/oauth` 200 → lượt truy cập; `POST /chat/messages` 200 → lượt tương tác chatbot. Tài khoản tạo qua OAuth hiện chỉ được tính là lượt truy cập. Tắt ghi sự kiện: `HEALTH_STATS_RECORD_EVENTS=false`.
- Spring Boot đếm sự kiện theo ngày rồi gửi `POST /v1/system/statistics` (chỉ ngày và số đếm) cho `services/stats`; Django điền các ngày trống, cộng tổng và gắn nhãn.

Lỗi: 401 chưa đăng nhập, 403 `ACCESS_DENIED` (A1, không phải ADMIN), 400 `HEALTH_STATS_RANGE_INVALID` (A2: sai định dạng, ngày bắt đầu sau ngày kết thúc, khoảng quá rộng), 503 `HEALTH_STATS_UNAVAILABLE` (A4: không đọc hoặc không tổng hợp được, kèm thông báo để thử lại; hoặc chế độ không có cơ sở dữ liệu).

### M6 – UC-13 Theo dõi thói quen

Đã chạy ở `DATA_MODE=postgres` (mock trả 503 `AUTH_NOT_CONFIGURED`). User là chủ của access token; "hôm nay" là ngày theo múi giờ `LIFESTYLE_ZONE` (mặc định `Asia/Ho_Chi_Minh`), qua nửa đêm giờ đó là sang ngày mới. Kiểu dữ liệu: `TodayPlan`, `CompletionResult` trong `packages/contracts`.

| Route                                             | Kết quả                                                                                                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/lifestyle/plan`                             | Hoạt động hôm nay của lộ trình đang dùng, đã hoàn thành chưa, streak từng hoạt động, `planStreak` (số ngày liên tiếp hoàn thành mọi hoạt động) |
| PUT `/lifestyle/completions/:activityId/:date`    | Đánh dấu hoàn thành ngày `yyyy-mm-dd`, từ ngày bắt đầu lộ trình tới hôm nay. Gửi lặp không tạo bản ghi mới                                     |
| DELETE `/lifestyle/completions/:activityId/:date` | Bỏ đánh dấu, chỉ cho ngày hôm nay                                                                                                              |

Kết quả PUT/DELETE được đọc lại từ database sau khi ghi. Lỗi: 404 `LIFESTYLE_PLAN_NOT_FOUND` (chưa có lộ trình, chuyển sang UC-12), 404 `ACTIVITY_NOT_IN_PLAN`, 400 `INVALID_COMPLETION_DATE` (sai định dạng, tương lai, trước ngày bắt đầu), 409 `COMPLETION_LOCKED` (bỏ đánh dấu ngày cũ), 403 `CSRF_INVALID` khi thiếu `X-XSRF-TOKEN`.

### M6 – UC-12 Chọn lộ trình sinh hoạt

Cùng điều kiện như UC-13, thêm tiên điều kiện: consent mới nhất của người dùng phải đồng ý xử lý dữ liệu sức khỏe (đọc qua `accounts.api.ConsentQuery`). Dị ứng đọc qua `health.api.HealthProfileQuery`. Chỉ trả mẫu `APPROVED`. Mẫu `is_synthetic` chỉ hiện khi bật `SEED_SYNTHETIC`, và production luôn chặn seed. Kiểu dữ liệu: `TemplateCatalog`, `TemplatePreview`, `AppliedPlan` trong `packages/contracts`.

| Route                                | Kết quả                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/lifestyle/templates?goal=`     | Mẫu đã duyệt mà người dùng được áp dụng; `goal` là `SLEEP`, `MAINTAIN`, `GAIN`, `LOSE` hoặc bỏ trống (mọi mục tiêu). Loại mẫu chứa dị ứng đã khai (A2). Chưa có hồ sơ: `profileMissing = true`, ẩn mẫu cần hồ sơ (A1). Danh sách rỗng kèm `message`, không tự tạo kế hoạch (A3)                                                                                                                                                                                                                                                                                                                                |
| GET `/lifestyle/templates/:id`       | Xem trước: mô tả, thời lượng, lịch hoạt động, đối tượng không phù hợp, nguồn, khuyến nghị hỏi nhân viên y tế, `current` (đang là lộ trình hiện tại). Không thay đổi gì (A4)                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET `/lifestyle/plans/history`       | Các lộ trình đã kết thúc của người dùng, mới nhất trước theo thời điểm kết thúc (kể cả khi đổi nhiều lần trong một ngày), tối đa `LIFESTYLE_HISTORY_LIMIT` (mặc định 100). Mỗi lộ trình: `templateTitle`, `startedOn`, `endedOn`, `days` (tính cả hai đầu), `activityCount`, `completedDays`, `completionCount`, `completionRate` (= completionCount / (days × activityCount), làm tròn 2 chữ số, null khi mẫu không có hoạt động). Chỉ đọc, cần consent. Số liệu vẫn đúng sau khi job dọn dữ liệu đã tóm tắt completion cũ                                                                                    |
| PUT `/lifestyle/plan` `{templateId}` | Áp dụng hoặc đổi lộ trình. Server kiểm tra lại mọi điều kiện. Đổi lộ trình đặt `ended_on` cho lộ trình cũ (giữ lịch sử và completion), mỗi người chỉ một lộ trình đang dùng. Gửi lại mẫu đang dùng thì `changed = false`. Trong cùng transaction, nhắc UC-14 đang bật gắn với hoạt động mà lộ trình mới không có sẽ bị tạm tắt (`disabledReason = PLAN_SWITCH`); `remindersTurnedOff` cho biết số nhắc đã tắt. `restorableReminderIds` liệt kê các nhắc bị tạm tắt ở lần đổi trước mà hoạt động có lại trong lộ trình này; server không tự bật lại, giao diện hỏi người dùng rồi gửi PATCH `{"enabled": true}` |

Lỗi: 403 `HEALTH_CONSENT_REQUIRED`, 400 `INVALID_GOAL`, 400 `INVALID_TEMPLATE_ID`, 404 `LIFESTYLE_TEMPLATE_NOT_FOUND` (không tồn tại, chưa duyệt hoặc không được hiển thị: cùng một câu trả lời để không lộ bản nháp), 409 `TEMPLATE_HAS_ALLERGEN` (A2), 409 `HEALTH_PROFILE_REQUIRED` (A1), 409 `LIFESTYLE_PLAN_CONFLICT` (hai yêu cầu đổi lộ trình cùng lúc).

### M6 – UC-14 Thiết lập nhắc nhở

Cùng điều kiện đăng nhập như UC-13; mỗi người chỉ thấy và sửa nhắc của mình. Tạo nhắc, bật lại hay sửa nhắc cần consent xử lý dữ liệu sức khỏe (403 `HEALTH_CONSENT_REQUIRED`). Khi đã rút consent, chủ nhắc vẫn xem danh sách, tắt bằng body chỉ có `{"enabled": false}` và xóa được; worker không gửi nhắc nào cho người không còn consent. Khi đổi lộ trình, nhắc gắn với hoạt động không còn trong lộ trình mới bị tắt; lần gửi trước đó giữ nguyên trong lịch sử. Nhắc độc lập, hoặc gắn hoạt động mà lộ trình mới cũng có (cùng mã), vẫn gửi bình thường. Muốn bật lại nhắc đã bị tắt vì lý do này thì gửi kèm `activityId` của lộ trình đang dùng hoặc `null`, nếu không sẽ nhận 404 `ACTIVITY_NOT_IN_PLAN` (trừ khi lộ trình đang dùng lại có hoạt động đó). Nhắc tạm tắt có `disabledReason = PLAN_SWITCH` và không tính vào `REMINDERS_MAX_PER_USER`; bật lại thì lý do về `null` và nhắc được tính lại vào giới hạn, nên có thể nhận 409 `REMINDER_LIMIT_REACHED`. Tắt bằng tay một nhắc đang tạm tắt thì nhắc vẫn giữ lý do `PLAN_SWITCH`. Kiểu dữ liệu: `ReminderList`, `Reminder`, `ReminderInput` trong `packages/contracts`.

| Route                             | Kết quả                                                                                                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET `/lifestyle/reminders`        | Nhắc của người dùng, lần gửi kế tiếp `nextSendAt` (null khi tắt), lần gửi gần nhất `lastDelivery` (`PENDING`, `SENT`, `FAILED`) và `availableChannels` (kênh bật được ngay, A2)      |
| POST `/lifestyle/reminders`       | Tạo nhắc, trả 201. Bắt buộc `localTime` và `content` (hoặc `activityId`, khi đó tiêu đề hoạt động là nội dung). Mặc định: mọi ngày, múi giờ `LIFESTYLE_ZONE`, kênh `EMAIL`, đang bật |
| PATCH `/lifestyle/reminders/:id`  | Chỉ đổi các trường gửi lên. `{"enabled": false}` dừng mọi lần gửi kế tiếp. Lần gửi có giờ trước thời điểm lưu không được gửi                                                         |
| DELETE `/lifestyle/reminders/:id` | Xóa nhắc cùng nhật ký gửi                                                                                                                                                            |

Trường: `content` 1–200 ký tự, không có ký tự điều khiển; `localTime` dạng 24 giờ `HH:mm`; `daysOfWeek` danh sách khác rỗng các số 1 (thứ Hai) đến 7 (Chủ nhật); `timezone` mã múi giờ IANA; `channel` `EMAIL` hoặc `WEB_PUSH`; `activityId` mã hoạt động của lộ trình đang dùng hoặc `null`; `enabled`. Thời điểm trong kết quả là ISO-8601 UTC.

Gửi nhắc: worker trong backend chạy mỗi `REMINDERS_POLL` (mặc định 1 phút), giữ chỗ từng lần gửi trong `lifestyle.reminder_deliveries` (UNIQUE `reminder_id, scheduled_for`) rồi mới gửi, nên chạy lại, thử lại hay nhiều backend cùng lúc không gửi trùng. Lần gửi lỗi ghi `FAILED` kèm mã lỗi và được thử lại trên cùng dòng, tối đa `REMINDERS_MAX_ATTEMPTS` lần (A3). Lần gửi có giờ trước lần lưu nhắc gần nhất (sửa giờ, tắt rồi bật lại) thì không thử lại. Câu giữ chỗ kiểm tra lại nhắc còn bật, nên tắt nhắc trong lúc worker đang chạy thì lần đó không gửi. Nhắc trễ quá `REMINDERS_WINDOW` (mặc định 10 phút) thì bỏ qua. Trước khi giữ chỗ, worker đọc consent của người dùng; không còn consent thì bỏ qua cả lần gửi mới lẫn lần thử lại và không ghi dòng gửi. Email dùng `SMTP_*` và `MAIL_FROM` như M5; địa chỉ đọc qua `accounts.api.AccountContactQuery`. `REMINDERS_ENABLED=false` chỉ dừng việc gửi.

Lưu trữ và dọn dữ liệu M6 (SCRUM-164): job chạy mỗi ngày theo `LIFESTYLE_RETENTION_CRON` (mặc định 03:30 theo `LIFESTYLE_ZONE`), xóa theo lô `LIFESTYLE_RETENTION_BATCH_SIZE`. Thời hạn (ISO-8601, đổi được qua env): lần gửi `SENT`/`SKIPPED` sau `LIFESTYLE_RETENTION_SENT_DELIVERIES` (90 ngày); `FAILED`/`PENDING` sau `LIFESTYLE_RETENTION_FAILED_DELIVERIES` (30 ngày); completion của lộ trình đã kết thúc quá `LIFESTYLE_RETENTION_ENDED_PLAN_COMPLETIONS` (365 ngày) được tóm tắt vào lộ trình rồi xóa, nên `GET /lifestyle/plans/history` vẫn trả số liệu; nhắc tạm tắt do đổi lộ trình không được sửa quá `LIFESTYLE_RETENTION_PAUSED_REMINDERS` (90 ngày) bị xóa. Nhắc do người dùng tự tắt không bị job xóa. `LIFESTYLE_RETENTION_ENABLED=false` giữ toàn bộ dữ liệu. Xóa tài khoản (UC-03) vẫn xóa ngay mọi dữ liệu M6.

Lỗi: 403 `HEALTH_CONSENT_REQUIRED`, 400 `INVALID_REMINDER` (A1, `message` nói trường nào sai; trường lạ cũng bị từ chối), 404 `REMINDER_NOT_FOUND` (không tồn tại hoặc của người khác), 404 `ACTIVITY_NOT_IN_PLAN`, 409 `REMINDER_CHANNEL_UNAVAILABLE` (A2: kênh chưa cấu hình hoặc chưa được phép; Web Push chưa có nên luôn trả lỗi này khi bật), 409 `REMINDER_LIMIT_REACHED` (quá `REMINDERS_MAX_PER_USER`, mặc định 20, không tính nhắc tạm tắt do đổi lộ trình).

Đây là route ban đầu để chia việc, không phải danh sách API cuối. Chi tiết bài viết, form mẫu kế hoạch, email/OAuth, hàng đợi duyệt và các nhánh UC cần được chủ module bổ sung, cập nhật tài liệu và contract. Không đánh dấu một UC hoàn thành chỉ vì route đã tồn tại.
