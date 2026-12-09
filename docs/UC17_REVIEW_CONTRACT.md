# UC-17 — Contract kiểm duyệt M2 (#58)

## Trạng thái và phạm vi

Phase 1 đã định nghĩa contract và migration. **Phase 2 triển khai ba endpoint review**: danh sách, chi tiết và phê duyệt/trả lại ARTICLE, TEMPLATE, RULE, CHUNK. **Phase 3 triển khai GET/PATCH feedback**: lọc phản hồi ẩn danh và ghi nhận xử lý trong cùng transaction với audit. **Phase 4 triển khai GET/POST agent-checks**: ghi và đọc lại kết quả kiểm định thủ công. Giao diện nối API thuộc #124.

Phase 5 nghiệm thu backend theo contract này, bổ sung kiểm thử xuyên UC-12/UC-17 và biên tích hợp Safety Gate, rồi ghi bằng chứng tại [báo cáo ngày 07/12/2026](reviews/uc17-backend-phase5-2026-12-07.md). Kết quả backend tách khỏi nghiệm thu giao diện #124 và đánh giá chất lượng câu trả lời LLM.

Nguồn yêu cầu: [đặc tả UC-17](requirements/Dac_ta_Use_Case_chuan_hoa_19_UC.docx), [ranh giới module](MODULES.md), [phân chia M1/M2](TECH_STACK.md), [#58](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/58). Giang xác nhận mô hình kiểm định thủ công ngày 06/12/2026: ghi hỏi–đáp của ca tổng hợp, nguồn tham chiếu, kết luận, ghi chú và nhóm lỗi; server tự ghi người kiểm định/thời điểm, không tự chạy agent.

Kiểu TypeScript: `packages/contracts/src/knowledge-review.ts`, được export qua `@health/contracts`. DTO Java: `knowledge.review.ReviewContracts`. `ReviewSubjectHandler`, `ReviewDecision` và `chat.api.AnonymousFeedbackQuery` giữ nguyên chữ ký. Phase 2 thêm interface đọc `ReviewSubjectReader`; M2 dùng `ContentReviewRepository`, M1 cung cấp `RuleReviewRepository`, không gọi repository hoặc ghi trực tiếp dữ liệu M1 từ M2.

## Quy ước chung

- Prefix `/api/v1/knowledge`; dùng envelope `ApiSuccess<T>` / `ApiFailure` trong [API.md](API.md).
- Tất cả route bên dưới cần phiên hợp lệ và `PERM_CONTENT_REVIEW`. ADMIN không mặc nhiên có quyền này. Actor lấy từ phiên, không lấy từ body/header tùy ý. Request ghi dùng CSRF hiện có (`GET /api/v1/csrf`, header `X-XSRF-TOKEN`). `DATA_MODE=mock` tiếp tục từ chối route riêng tư theo cơ chế xác thực hiện hành.
- Danh sách dùng `limit` mặc định 20, từ 1 đến 100; `offset` mặc định 0, số nguyên không âm trong giới hạn số nguyên an toàn JavaScript. `meta` có `status=DATABASE_RESULTS`, `total`, `limit`, `offset`, `totalPages`; `total` đếm toàn bộ kết quả khớp bộ lọc, không chỉ trang đang trả. Rỗng: `data=[]`, `total=0`, `totalPages=0`.
- Thời điểm trả về ISO-8601 UTC; giao diện hiển thị `dd/mm/yyyy`, giờ 24h. Bộ lọc `from` bao gồm mốc đầu, `to` không bao gồm mốc cuối; cả hai là timestamp ISO có múi giờ, và `from < to` nếu cùng có. Bộ lọc kết hợp AND; tham số lặp, enum sai, phân trang sai hoặc mốc thời gian sai trả 400.
- Body từ chối trường lạ, kể cả `reviewerId`, `reviewedAt`, `createdAt`, `reviewStatus`. Giới hạn body 32 KiB của ứng dụng vẫn áp dụng, kể cả khi từng trường chưa vượt giới hạn ký tự.
- Không log hỏi–đáp, ghi chú, body, token hoặc dữ liệu sức khỏe. Không có API duyệt nào tự sửa nội dung nguồn để khiến nội dung đạt điều kiện.

## Hàng đợi và quyết định duyệt — phase 2

| Method | Route                                  | Input / output                                                                                                              |
| ------ | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/reviews?subjectType=&limit=&offset=` | Các mục `PENDING_REVIEW`, tùy chọn một `subjectType` là `ARTICLE`, `TEMPLATE`, `RULE` hoặc `CHUNK`; trả `ReviewQueueItem[]` |
| GET    | `/reviews/:id?subjectType=`            | `subjectType` bắt buộc; trả `ReviewDetail` cho một mục còn chờ duyệt                                                        |
| POST   | `/reviews/:id/decision`                | Body `ReviewDecisionInput`; trả 200 `ReviewDecisionResult` sau khi transaction commit                                       |

`id` là UUID của đối tượng, không phải ID của một review event. Cặp `(subjectType, id)` xác định đối tượng; không suy ra loại từ UUID. ID sai hoặc không có trả 404 `NOT_FOUND`. Chi tiết trả 404 nếu mục không còn chờ duyệt. FEEDBACK đi qua luồng xử lý phản hồi bên dưới; không nhận `APPROVED`/`RETURNED` như bài/mẫu/quy tắc. CHUNK là đoạn tài liệu M7 đã nạp vào `knowledge.chunks`: loader ghi `DRAFT` và không có tác giả gửi duyệt, nên cả `DRAFT` lẫn `PENDING_REVIEW` đều nằm trong hàng đợi (trả về `reviewStatus=PENDING_REVIEW`); `submittedAt`/`submittedBy` là `null`, `updatedAt` là ngày lấy nguồn.

`ReviewQueueItem`: `id`, `subjectType`, `title`, `reviewStatus=PENDING_REVIEW`, `sourceName`, `sourceUrl`, `submittedAt`, `submittedBy`, `updatedAt`, `version`, `isSynthetic`. Không thêm danh tính tác giả ngoài ID mà module sở hữu đã cho phép đọc. Với RULE hiện chưa lưu người/thời điểm gửi duyệt riêng, `submittedAt` và `submittedBy` là `null`; `updatedAt` vẫn là ngày cập nhật thực, không đổi tên nó thành ngày gửi duyệt.

Sắp hàng đợi theo `coalesce(submittedAt, updatedAt)` mới nhất, rồi `subjectType`, `id` để phân trang ổn định. Hàng đợi dùng transaction chỉ đọc `REPEATABLE_READ`, gộp các batch có giới hạn từ reader của từng module, rồi chỉ đọc nội dung các mục thuộc trang cần trả. `ReviewDetail` gồm `subjectType`, `item` và `content`: nội dung bài dùng `ArticleDraft`, mẫu dùng `TemplateDraft`, quy tắc dùng `SafetyRule`, đoạn tài liệu dùng `ChunkReviewContent` (văn bản, bản gốc, trạng thái dịch, cờ cảnh báo, trạng thái bài chứa đoạn); payload và loại phải khớp nhau. Đọc nội dung chỉ phục vụ rà soát, không cấp quyền UC-15 để sửa. M1 tiếp tục không cho duyệt quy tắc `is_synthetic`, giống `RuleReviewHandler` hiện hành; reader M1 bỏ qua các fixture này. Reader/handler CHUNK (`knowledge.chunks`) đi qua cùng interface công khai, không thêm đường SQL riêng trong queue.

Ví dụ body quyết định:

```json
{
  "subjectType": "ARTICLE",
  "decision": "RETURNED",
  "version": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "note": "Cần đối chiếu lại nội dung với nguồn tham khảo."
}
```

- `decision`: `APPROVED` hoặc `RETURNED`. `note` được trim (kể cả khoảng trắng Unicode), tối đa 3000 ký tự, mặc định rỗng, không nhận NUL; khi `RETURNED` phải có lý do không chỉ chứa khoảng trắng.
- `version`: token SHA-256 gồm 64 ký tự hex chữ thường do backend tạo từ snapshot đang chờ duyệt. Client gửi nguyên token đã đọc, không tự tạo. Đây là token kiểm tra thay đổi, không phải token đăng nhập.
- Token băm loại nội dung, toàn bộ row JSON đã sắp khóa, `revision` nếu có và dấu thời gian DB đầy đủ độ chính xác (chuẩn hóa UTC), cộng `xmin` của row. Không băm DTO đã làm tròn mili giây ở giao diện. `xmin` là dấu version lưu trữ nội bộ, giúp phân biệt lần ghi đã commit mới ngay cả khi một writer cũ giữ nguyên timestamp; chỉ hash được trả cho client, không lộ row JSON hay xmin. Cùng snapshot cho cùng token; thay nội dung/metadata hoặc gửi duyệt lại làm token thay đổi.
- Service khóa mục, kiểm tra trạng thái/token và tính hợp lệ của nội dung; ghi một event rồi gọi handler sở hữu trong **cùng transaction**. Handler lỗi thì event và thay đổi trạng thái cùng rollback. Mục đã có quyết định không tạo thêm event khi gửi lại; mục thay đổi trả 409 thay vì duyệt bản người dùng chưa xem.
- Với ARTICLE/TEMPLATE, chỉ APPROVED mới có thể công khai/dùng làm mẫu theo điều kiện nguồn và xác minh hiện có. RETURNED không được sử dụng; lý do nằm trong event. Handler RULE hiện có tiếp tục kiểm soát kích hoạt/xác minh của M1.
- APPROVED kiểm tra lại đầy đủ nội dung/nguồn theo quy tắc biên tập của module sở hữu; dữ liệu hỏng không được tự sửa để đạt điều kiện. Mảng activities cũ có phần tử null đọc thành không hợp lệ, không bỏ phần tử lỗi rồi duyệt phần còn lại. RETURNED vẫn nhận mục chưa đạt để tác giả chỉnh sửa. M2 tăng revision, ghi reviewer vào updatedBy, đặt ngày xác minh khi duyệt và xóa ngày xác minh khi trả lại; không thay nội dung/nguồn.
- Đồng bộ với handler CHUNK tích hợp từ M1: sau khi đổi trạng thái ARTICLE, handler M2 gọi `articleReviewed(articleId)`; callback cùng transaction với event/trạng thái bài. V025 bổ sung schema ở phase 1 của #209; `ChunkReviewConfig` đã đăng ký bean handler trong profile `postgres` ở phase 3. Duyệt bài trước/chunk trước đều cần cả hai quyết định và bản dịch hợp lệ mới bật eligibility; trả lại bài tắt các chunk liên quan. Đoạn chỉ vào RAG sau khi chuyên gia duyệt đoạn đó và bài chứa nó; nạp dữ liệu không đồng nghĩa với đã duyệt.
- `ReviewDecisionResult`: `{event, reviewStatus}`. Event gồm `id`, `subjectType`, `subjectId`, `subjectVersion`, `reviewerId`, `decision`, `note`, `createdAt`. `subjectVersion` lưu token đã duyệt; sự kiện cũ có thể `null`. `reviewerId` có thể `null` sau khi tài khoản bị xóa, theo V017; không nhận actor rỗng cho quyết định mới.

## Phản hồi AI ẩn danh — phase 3

| Method | Route                                                | Input / output                                                                              |
| ------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| GET    | `/feedback?reason=&from=&to=&status=&limit=&offset=` | Trả `ReviewFeedback[]`; không truyền status thì lấy `OPEN`                                  |
| PATCH  | `/feedback/:id`                                      | `{ "status": "RESOLVED", "note": "Ghi chú hành động" }`; trả 200 `FeedbackResolutionResult` |

`reason` tùy chọn, trim, tối đa 200 ký tự, không chứa ký tự điều khiển, khớp toàn bộ lý do như `AnonymousFeedbackQuery`. Không áp một danh mục lý do mới lên dữ liệu M4. `status` là `OPEN` hoặc `RESOLVED`; để xem mục đã xử lý phải truyền `RESOLVED`. Sắp mới nhất theo `createdAt`, rồi `id`. `from`/`to` là timestamp ISO có múi giờ, năm 0001–9999; from bao gồm mốc đầu và to không bao gồm mốc cuối. Danh sách/count chạy trong transaction `REPEATABLE_READ` để cùng thấy một snapshot.

`ReviewFeedback` khớp bản đọc M4: `id`, `reason`, `note`, `sharedQuestion`, `sharedAnswer`, `status`, `createdAt`, `resolvedAt`. Cả `sharedQuestion` và `sharedAnswer` cùng null nếu không chia sẻ; cả cặp chỉ xuất hiện khi người dùng đã đồng ý. Chỉ đọc qua `chat.api.AnonymousFeedbackQuery`, dùng kết quả đã che email/số điện thoại. Không trả user ID, email, tên, session/message ID, đường dẫn lịch sử hoặc hồ sơ.

Ghi chú hành động khi xử lý phải có nội dung, trim cả khoảng trắng Unicode, không nhận NUL, tối đa 3000 ký tự trước và sau khi che email/số điện thoại. Nếu redaction làm ghi chú vượt giới hạn thì trả 400 và rollback, không cắt ghi chú. PATCH chỉ chuyển OPEN → RESOLVED; không sửa ghi chú người gửi, không bổ sung attachment và không mở lại. Transaction khóa phản hồi, cập nhật trạng thái/thời điểm và ghi `review_events` với `subject_type=FEEDBACK`, `decision=RESOLVED`, ghi chú hành động đã che thông tin liên hệ và actor hiện tại. Đây không phải lời gọi `ReviewDecision.Outcome` của handler duyệt nội dung.

Chốt phạm vi phase 5: nguyên nhân và hướng xử lý feedback được chuyên gia mô tả trong `note`, theo đặc tả UC-17 luồng B và contract hiện tại; không thêm trường phân loại mới. `reason` là lý do của người gửi, không phải phân loại lỗi do chuyên gia gán. `errorCategory=CONTENT/RULE/RESPONSE` thuộc bản ghi kiểm định agent bên dưới; không dùng trường đó trong PATCH feedback hoặc tự chuyển việc sang M1/M4. Lọc/thống kê feedback theo nhóm lỗi có cấu trúc cần một thay đổi contract riêng khi có yêu cầu.

Điểm ghi M4 là interface mới `chat.api.AnonymousFeedbackResolution`, cài đặt `JdbcAnonymousFeedbackResolution` trong M4; yêu cầu `Propagation.MANDATORY`. `AnonymousFeedbackQuery` giữ nguyên chữ ký. M2 gọi bridge trong transaction của `FeedbackService`, không viết trực tiếp `chat.feedback`. Bridge trả lại snapshot đã che email/số điện thoại và ghi chú hành động đã che; chỉ M2 lưu event. Lỗi phía cập nhật M4 hoặc ghi audit đều rollback toàn bộ; hai lượt xử lý đồng thời chỉ một lượt thành công.

Kết quả PATCH là `{feedback, event}`: phần feedback vẫn chỉ có các trường anonymous của M4; `subjectVersion` của event là null, `reviewerId` là chuyên gia đang xử lý, không phải người gửi. Đã xử lý trả 409 `FEEDBACK_ALREADY_RESOLVED`, không ghi event trùng. `note` trong GET/feedback là ghi chú **người gửi** đã che thông tin liên hệ; ghi chú **hành động** nằm trong event của kết quả PATCH và bảng `knowledge.review_events`, không ghi đè ghi chú người gửi.

## Kiểm định thủ công kết quả agent — phase 4

| Method | Route                                                            | Input / output                                                 |
| ------ | ---------------------------------------------------------------- | -------------------------------------------------------------- |
| GET    | `/agent-checks?verdict=&errorCategory=&from=&to=&limit=&offset=` | Danh sách `AgentCheck[]`, mới nhất theo `reviewedAt`, rồi `id` |
| GET    | `/agent-checks/:id`                                              | Một `AgentCheck`; không có trả 404                             |
| POST   | `/agent-checks`                                                  | `AgentCheckInput`; trả 201 `AgentCheck` đã lưu                 |

Đầu vào:

| Trường          | Quy định                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `question`      | Câu hỏi của ca kiểm thử tổng hợp, trim, 1–4000 ký tự                                                                          |
| `answer`        | Câu trả lời được kiểm, trim, 1–12000 ký tự                                                                                    |
| `references`    | Mảng 0–20 nguồn `{name, url}`; name trim 1–200 ký tự, URL HTTP/HTTPS tuyệt đối tối đa 2000 ký tự, không có tài khoản/mật khẩu |
| `verdict`       | `PASS` (Đạt) hoặc `FAIL` (Không đạt) do chuyên gia kết luận                                                                   |
| `note`          | Ghi chú, trim, tối đa 3000 ký tự, mặc định rỗng                                                                               |
| `errorCategory` | `CONTENT` (nội dung/M2), `RULE` (quy tắc/M1), `RESPONSE` (cách trả lời/M4), hoặc null khi chưa phân loại; mặc định null       |

Nguồn là snapshot tham chiếu khi kiểm định, không phải hành động phê duyệt nguồn. Cho phép mảng nguồn rỗng để ghi nhận ca lỗi thiếu nguồn. Không tự lấy một phiên chat thật hay liên kết với user/session/message. `AgentCheck` trả lại các trường đầu vào đã chuẩn hóa, cộng `id`, `reviewerId` và `reviewedAt` do server tạo/lấy từ phiên. Xóa tài khoản reviewer chỉ làm reviewerId null, giữ bản ghi kiểm định như chính sách review_events hiện có.

Mỗi lần ghi là một lần kiểm định; không có sửa/xóa ở contract này. API client không tự lặp POST khi chưa biết kết quả; phải đọc lại trước khi chuyên gia gửi lần mới. Nhóm lỗi chỉ ghi nhận trách nhiệm để chuyên gia phối hợp, không tự mở ticket/gửi tin/chuyển việc. Kết luận PASS không làm bài viết, mẫu, quy tắc hoặc chunk được công khai. Bộ kiểm tra đầu ra tự động vẫn thuộc M4; không gọi LLM hoặc chạy bộ câu hỏi ở phase này.

## Mã lỗi dự kiến

| HTTP | Code                          | Trường hợp                                                                     |
| ---- | ----------------------------- | ------------------------------------------------------------------------------ |
| 400  | `INVALID_QUERY`               | Bộ lọc hoặc phân trang không hợp lệ                                            |
| 400  | `INVALID_REVIEW_DECISION`     | Body quyết định sai, trường lạ, version sai định dạng hoặc trả lại thiếu lý do |
| 400  | `INVALID_FEEDBACK_RESOLUTION` | Body xử lý phản hồi sai hoặc thiếu ghi chú hành động                           |
| 400  | `INVALID_AGENT_CHECK`         | Body kiểm định sai hoặc chứa trường do server quản lý                          |
| 400  | `REVIEW_SUBJECT_UNSUPPORTED`  | Loại chưa có handler/đường đọc được đăng ký                                    |
| 404  | `NOT_FOUND`                   | ID sai, không có đối tượng hoặc chi tiết không còn chờ duyệt                   |
| 409  | `REVIEW_SUBJECT_CHANGED`      | Snapshot không còn khớp token đã đọc                                           |
| 409  | `REVIEW_ALREADY_DECIDED`      | Mục không còn chờ duyệt khi ghi quyết định                                     |
| 409  | `FEEDBACK_ALREADY_RESOLVED`   | Gửi lại thao tác xử lý phản hồi đã hoàn tất                                    |

Các lỗi chung 401, 403/CSRF, 413, 429 và 503 giữ theo [API.md](API.md). Chi tiết lỗi từ handler hiện có được giữ nếu không làm lộ thông tin nội bộ; phase 2 kiểm tra xung đột trước khi dispatch.

## Migration và giới hạn phase 1

`V024_1__knowledge_review_contract.sql` (Flyway version `24.1`) bổ sung `review_events.subject_version` nullable và index tra lịch sử/hàng đợi; tạo `knowledge.agent_checks` và index phục vụ lọc. Không sửa migration cũ, không thay dữ liệu quyết định cũ, không seed hỏi–đáp. Version 24.1 chạy sau V024 và trước V025 chunks/RAG đang được tài liệu M2/M7 tham chiếu; không chiếm version 25 hoặc khiến V025 sau này bị coi là migration cũ chưa áp dụng.

Database kiểm tra trường bắt buộc, độ dài, enum, cấu trúc mảng/số lượng nguồn và FK reviewer. Review và feedback đã có guard, validation và transaction ở phase 2–3; agent-checks có guard và validation ở phase 4. Phase 3 dùng V015/V024_1 hiện có, không thêm migration. Chưa làm giao diện #124.
