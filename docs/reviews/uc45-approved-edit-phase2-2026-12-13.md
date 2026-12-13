# UC-15 — Nghiệm thu backend sửa bài đã duyệt #45, phase 2 bổ sung

Ngày thực hiện: 13/12/2026. Nền mã nguồn `f88957f`, nhánh
`45-uc-15-quan-ly-bai-viet-va-mau-ke-hoach`. Chưa commit phase 2.

## Đầu ra

Bổ sung 8 test cho contract [sửa bài đã duyệt](../UC15_APPROVED_EDIT_CONTRACT.md).
Không thay đổi code runtime, migration, giao diện #123 hoặc handler #58.

| Nhóm                  | Bằng chứng mới                                                                                                                                                                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP đọc/lưu lỗi      | GET biên tập không đổi bài công khai; PATCH rỗng, nguồn sai, trường trạng thái/revision/verifiedAt bị chặn; USER, khách và CSRF thiếu/sai không được ghi; row gốc giữ nguyên                                                                                    |
| HTTP ghi hợp lệ       | CONTENT_EXPERT và ADMIN sửa APPROVED giữ cùng ID/createdBy, về DRAFT, xóa metadata xác minh/gửi duyệt, tăng revision, ghi actor; public detail trả 404                                                                                                          |
| Giới hạn trạng thái   | Không xóa/submit trực tiếp APPROVED; không PATCH PENDING_REVIEW/RETIRED; mẫu APPROVED vẫn không được sửa                                                                                                                                                        |
| Lỗi storage           | Trigger gây lỗi ghi chunk: HTTP 500, bài và eligibility giữ nguyên, public detail vẫn trả 200                                                                                                                                                                   |
| Revision cũ           | Writer khác đổi revision sau lần đọc: CONTENT_CHANGED; không ghi đè nội dung, không rút bài hoặc retire chunk                                                                                                                                                   |
| Lưu giá trị không đổi | PATCH vẫn thu hồi mọi trạng thái chunk cũ của đúng bài, không tác động chunk của bài khác                                                                                                                                                                       |
| Duyệt lại/RAG         | Bài/chunk đã duyệt → PATCH → DRAFT và RETIRED/false → gửi → trả lại → sửa/gửi lại → duyệt. Public detail cùng ID trả nội dung mới; chunk cũ không trở lại retriever. Token duyệt cũ bị từ chối. Chunk mới chỉ vào RAG sau quyết định riêng; audit cũ giữ nguyên |
| Đồng thời             | Edit chờ chunk decision đang giữ khóa rồi retire chunk đã commit; chiều ngược lại, decision chờ edit rồi không duyệt được chunk RETIRED, event lỗi rollback                                                                                                     |

Test nằm trong `ContentAuthoringApiTest` (3 ca), `DraftServiceTest` (2 ca)
và `ChunkRagIntegrationTest` (3 ca). Ca RAG dùng MockMvc, PostgreSQL và
bean `ReviewHandlers`/`KnowledgeRetriever` thật; chỉ dịch vụ AI bên ngoài
được stub, không gọi LLM. Chunk mới là fixture kiểm thử, không nghiệm thu
pipeline crawl/dịch/chia chunk M7 trong phase này.

## Kiểm tra

```powershell
mvn.cmd -B -o -f backend/pom.xml verify
```

Môi trường: Maven 3.9.10, Java 21.0.1, PostgreSQL nhúng 14.15 với toàn bộ
27 migration tới V026. Mỗi bộ kiểm thử dùng database riêng do TestDatabase
tạo; không dùng dữ liệu demo. Log local: `tests/results/uc45-phase2/backend-verify.log`;
JUnit XML ở `tests/results/backend/` (gitignore).

Kết quả lượt toàn bộ: 452 test, 1 failure và 3 error do cấu hình local:
`DATA_MODE` từ `.env` có dấu nháy khiến profile thành `'postgres'`, đồng thời
giá trị `app.data-mode` không đúng kỳ vọng của test mock. Toàn bộ 8 test mới
và các test nghiệp vụ khác đều đạt. Không sửa `.env` hoặc runtime để xử lý.

Chạy lại hai nhóm bị ảnh hưởng với biến môi trường của tiến trình:

```powershell
$env:DATA_MODE = 'mock'
$env:WEB_ORIGIN = 'http://127.0.0.1:5173'
mvn.cmd -B -o -f backend/pom.xml '-Dtest=SwaggerEnabledTest' verify
mvn.cmd -B -o -f backend/pom.xml '-Dtest=ApiTest' test
```

`SwaggerEnabledTest`: 3/3 đạt; `ApiTest`: 10/10 đạt. Đóng gói Spring Boot
JAR thành công. Log tương ứng: `swagger-package.log` và
`api-test-clean-env.log` trong cùng thư mục kết quả. Tổng hợp 452 test
khác nhau đều đạt sau khi chạy lại các nhóm trên; không tuyên bố lượt
`verify` toàn bộ ban đầu thành công.

## Phạm vi hoàn tất và bước tiếp theo

- Phase 2 nghiệm thu phần backend bổ sung của #45. Luồng duyệt hiện có
  đáp ứng contract; không cần tách sửa runtime sang nhánh #58 cho phương án này.
- Sau khi Giang kiểm tra/commit và merge backend, cập nhật main vào nhánh
  #123 để bổ sung giao diện sửa bài APPROVED và thông báo tạm ẩn khi lưu.
- Chưa kết luận TC-15-05 toàn ca hoặc đóng #123; phần thao tác giao diện
  còn ở nhánh #123. Không tự commit/push trong phase này.

Commit gợi ý:
`test(knowledge): UC-15 nghiệm thu sửa bài đã duyệt và RAG (Refs #45)`.
