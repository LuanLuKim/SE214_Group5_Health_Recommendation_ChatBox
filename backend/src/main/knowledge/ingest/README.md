# Nạp dữ liệu M7 vào `knowledge.*` (SCRUM-48, #50)

Phụ trách: M7 (LuanLu). Bảng `knowledge.chunks` và hàng đợi duyệt thuộc M2 (Giang).

## Làm gì

Đọc đầu ra của bộ chuẩn hóa và của `tools/translate`, rồi ghi vào `knowledge.articles` và `knowledge.chunks` trong **một transaction**. Lỗi ở bất kỳ dòng nào thì không ghi gì.

| Đầu vào | Lấy |
| --- | --- |
| `<translated-dir>/db_rows_vi.json` | bài: tiêu đề, nội dung tiếng Việt, chủ đề, nguồn |
| `<translated-dir>/chunks_vi.jsonl` | chunk: bản Việt, bản Anh để đối chiếu, nhãn phạm vi, kết quả cổng kiểm định bản dịch |
| `<normalized-dir>/chunks.jsonl` | thời điểm crawl thật của từng chunk (`fetched_at`), `rule_tags`, `normalizer_version` |
| `<normalized-dir>/articles/*.json` | `source_updated_at` của bài |
| `review-decisions` (tùy chọn) | quyết định duyệt SCRUM-148 (`review_decisions.json`): mã SHA256 bản chuyên gia đã duyệt, thời điểm ghi nhận |

## Quy tắc

- Mọi dòng mới đều là `DRAFT`, `rag_eligible = false`, `verified_at = NULL`. Loader không bao giờ duyệt. Chỉ UC-17 mới đặt `APPROVED`.
- Chỉ nạp kho `rag`. Trang thuốc (`expert_reference`) không bao giờ được nạp.
- Chạy lại với cùng file thì không đổi gì: không tăng `revision`, giữ nguyên quyết định duyệt.
- Văn bản đổi:
  - Dòng quay về `DRAFT`. Chunk về `rag_eligible = false`; bài bị xóa `verified_at` và thông tin gửi duyệt, `revision` tăng 1.
  - Lý do: quyết định duyệt cũ không áp dụng cho văn bản mới.
  - Chỉ đổi nhãn hoặc metadata thì vẫn giữ quyết định duyệt.
- Văn bản không đổi nhưng `translation_status` chuyển sang `pending` hoặc `flagged`: giữ quyết định duyệt, chunk về `rag_eligible = false`. Loader chỉ tắt, không bao giờ bật chunk; khi bản dịch đạt lại, chunk chỉ được bật lại qua UC-17 (`ChunkReviewHandler.articleReviewed`, PR #202).
- Chunk của một bài đã nạp nhưng không còn trong file thì chuyển `RETIRED`:
  - Thường gặp khi văn bản nguồn đổi, vì id chunk sinh từ nội dung.
  - Dòng được giữ lại để lưu lịch sử duyệt.
  - Nếu chunk xuất hiện lại thì về `DRAFT`.
- Không ghi đè bài do người viết (UC-15, `created_by` khác NULL) hoặc dữ liệu tổng hợp (`is_synthetic`).
- `translation_status` theo cổng kiểm định bản dịch, đã chốt với M2 ngày 20/11:

  | Giá trị | Khi nào |
  | --- | --- |
  | `pending` | Chưa có kết quả cổng kiểm định |
  | `auto_verified` | Qua cổng, không còn cảnh báo |
  | `flagged` | Còn cảnh báo hoặc không qua cổng; chờ người duyệt |
  | `reviewer_corrected` | Qua cổng, có câu người duyệt sửa, **và** chuyên gia đã duyệt lại đúng bản đang nạp: mã SHA256 của bản Việt (các dòng nối bằng LF) khớp một quyết định `APPROVED` trong file quyết định |
  | `NULL` | Chunk gốc tiếng Việt, không dịch; khi đó `original_text` và `translation_model` cũng NULL |

  Chunk có câu được sửa nhưng chưa được duyệt lại cả chunk thì ghi theo kết quả cổng chạy lại trên bản đã sửa.
  Khi duyệt bài (UC-17), điều kiện bản dịch để bật chunk là:

  ```sql
  translation_status IS NULL OR translation_status IN ('auto_verified', 'reviewer_corrected')
  ```

  `NULL` nghĩa là "không cần dịch": 37 chunk viết sẵn bằng tiếng Việt không qua bộ dịch. Chúng vẫn phải đạt duyệt nội dung như mọi chunk khác. `pending` và `flagged` không bao giờ được bật.

- Loader chỉ ghi quyết định vào `knowledge.review_events` khi có thời điểm ghi nhận (`approval_recorded_at`) và SHA-256 trong quyết định khớp bản tiếng Việt đang nạp.
  - loại `CHUNK`, đúng thời điểm trong file, dưới tài khoản `reviewer-id`;
  - tài khoản đó phải là `CONTENT_EXPERT` đang hoạt động, nếu không thì loader dừng và không ghi gì;
  - không có `reviewer-id` thì không ghi quyết định nào, báo cáo ghi số quyết định bị bỏ;
  - `reviewed_text_sha256` lưu SHA-256 của đúng văn bản đã đối chiếu. Với sự kiện nhập, `subject_version` là `NULL`. UC-17 dùng trường này để nhận diện snapshot khi duyệt trực tiếp;
  - nạp lại cùng file giữ nguyên sự kiện theo ID. Sự kiện cũ chưa có hash vẫn giữ `NULL`, kể cả khi nạp lại;
  - ghi quyết định **không** bật chunk: chunk chỉ vào RAG khi bài cha được duyệt qua UC-17.

- `translation_model` lấy từ cấu hình `translation-model` (`KNOWLEDGE_INGEST_TRANSLATION_MODEL`), không lấy từ file:
  - file dữ liệu dùng chung (Drive) không ghi bản dịch làm bằng gì; nếu file còn trường `model` thì loader bỏ qua;
  - mọi chunk đã dịch nhận cùng giá trị cấu hình; để trống thì cột là NULL;
  - chunk gốc tiếng Việt luôn NULL.

- Log chỉ ghi số đếm, không ghi nội dung.

## Chạy

Chỉ chạy được với `DATA_MODE=postgres`. Loader chạy một lần sau migration Flyway:

```
KNOWLEDGE_INGEST_ENABLED=true
KNOWLEDGE_INGEST_NORMALIZED_DIR=<thư mục chuẩn hóa>
KNOWLEDGE_INGEST_TRANSLATED_DIR=<thư mục bản dịch>
KNOWLEDGE_INGEST_REVIEW_DECISIONS=<các file review_decisions.json, cách nhau dấu phẩy>   # tùy chọn
KNOWLEDGE_INGEST_REVIEWER_ID=<id tài khoản CONTENT_EXPERT thật>                       # tùy chọn
KNOWLEDGE_INGEST_TRANSLATION_MODEL=<tên ghi vào translation_model>                     # tùy chọn, trống = NULL
```

Sau đó đặt `KNOWLEDGE_INGEST_ENABLED=false`.

## Schema và kiểm thử

`database/migrations/V025__knowledge_chunks.sql` (#209, phase 1) là schema thật cho loader, giữ tên cột theo contract đã chốt. `KnowledgeIngestTest` và `ChunkReviewHandlerTest` chạy trên migration Flyway này, không nạp thêm bảng đề xuất. File SQL schema tạm đã bỏ.

V025 tạo bảng, index tìm kiếm và cho phép event CHUNK; không nạp dữ liệu, không tự duyệt hoặc bật RAG. `JdbcKnowledgeRetriever` đã có ở phase 2 của #209 và tiếp tục dựa vào việc loader chỉ nạp corpus `rag`: bảng không lưu cột corpus. Test tích hợp nạp fixture rồi truy xuất xác nhận `expert_reference` vẫn nằm ngoài kết quả. Handler CHUNK đã đăng ký trong profile `postgres` ở phase 3 của #209; callback khi duyệt bài đồng bộ eligibility trong cùng transaction. Nạp dữ liệu M7 thật và hướng dẫn chạy thuộc #50.
