# UC-15 — Sửa bài đã duyệt #45, phase 1 bổ sung

Ngày thực hiện: 13/12/2026. Nền mã nguồn `17cceda`, nhánh
`45-uc-15-quan-ly-bai-viet-va-mau-ke-hoach`. Chưa commit phase 1.

## Đầu ra

- Ghi nhận phương án Giang đã chốt tại
  [contract sửa bài đã duyệt](../UC15_APPROVED_EDIT_CONTRACT.md) và cập nhật
  [API UC-15](../API.md): sửa cùng ID; chỉ khi lưu thành công mới rút bài
  khỏi công khai, chuyển về Nháp và chờ duyệt lại.
- `DraftService` tách điều kiện update khỏi điều kiện delete/submit.
  `ArticleDrafts` cho update thêm trạng thái APPROVED. Mẫu kế hoạch tiếp tục
  chỉ sửa DRAFT/RETURNED; bài PENDING_REVIEW/RETIRED không được sửa. Không
  mở quyền xóa hoặc submit trực tiếp bài APPROVED.
- `ArticleDraftRepository.update` giữ ID/createdBy/createdAt, ghi nội dung
  đã kiểm tra, updatedBy/updatedAt, tăng revision, đặt DRAFT và xóa
  verifiedAt/submittedAt/submittedBy. GET không ghi; validation lỗi không
  thay dữ liệu công khai.
- Mỗi PATCH bài thành công chuyển mọi chunk hiện có của bài thành RETIRED,
  rag_eligible=false. Cập nhật bài và thu hồi chunk trong một SQL statement,
  khóa bài trước chunk; không phụ thuộc transaction ngoài service. Khi
  revision không khớp thì không có bài/chunk nào được ghi. Lỗi ghi chunk
  rollback cả phần cập nhật bài.
- Không xóa chunk hoặc review event; không tạo/chia/dịch lại chunk khi
  sửa bài. Dữ liệu chunk mới cần qua luồng nạp/rà soát M7/UC-17 riêng.
  Duyệt lại bài không tự bật chunk RETIRED vì handler hiện chỉ bật chunk
  APPROVED. Phase 1 không sửa source handler #58, importer hay migration.
- Cập nhật thông báo CONTENT_NOT_EDITABLE cho phù hợp việc tách policy;
  không đổi status code, DTO hoặc allowlist body.

## Kiểm tra

Lệnh chạy từ gốc repo:

```powershell
mvn.cmd -B -o -f backend/pom.xml '-Dtest=DraftServiceTest,ContentAuthoringApiTest' test
```

- Maven 3.9.10, Java 21.0.1; PostgreSQL nhúng do TestDatabase tạo, áp dụng
  toàn bộ 27 migration tới V026, không dùng database demo.
- **19 test đạt**, 0 lỗi, 0 bỏ qua; `BUILD SUCCESS`.
- Test mới xác nhận lưu bài APPROVED giữ ID/metadata tạo, cập nhật editor,
  tăng revision, xóa xác minh/gửi duyệt, không còn ở API tra cứu và chunk
  cũ chuyển RETIRED/false.
- Test mới xác nhận đọc/validation lỗi giữ nguyên bài APPROVED và eligibility.
- Test mới dùng trigger lỗi ghi chunk để xác nhận rollback cả bài và chunk,
  không có outer transaction.
- Điều chỉnh test trạng thái khóa theo contract mới; kiểm tra xóa/submit
  bài APPROVED vẫn bị chặn và mẫu APPROVED vẫn không được sửa. Test API
  hồi quy hiện có tiếp tục đạt.
- `git diff --check` đạt. Log local (gitignore):
  `tests/results/uc45-phase1/targeted-tests.log`.

## Phần còn lại

- Phase 2 #45: nghiệm thu HTTP cho approved PATCH thành công/lỗi, quyền và
  CSRF; luồng gửi duyệt/duyệt lại; retriever không trả chunk cũ; ca biên
  đồng thời và hồi quy tích hợp. Chưa chạy toàn bộ suite backend ở phase 1.
- Chưa thay giao diện #123; nút sửa bài APPROVED sẽ bổ sung sau khi backend
  được nghiệm thu/merge. Không kết luận hoàn thành TC-15-05 hoặc toàn bộ #45.
- Dừng sau phase 1 để Giang kiểm tra và tự commit; chưa commit/push.

Commit gợi ý:
`feat(knowledge): UC-15 cho phép sửa bài đã duyệt và thu hồi chunk cũ (Refs #45)`.
