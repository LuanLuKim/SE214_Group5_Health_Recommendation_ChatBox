# UC-15 — Bổ sung sửa bài đã duyệt #123, phase 1

Ngày 13/12/2026, nền `6582cfe`, nhánh
`123-uc-15-giao-dien-man-hinh-quan-ly-bai-vie`.

## Đã triển khai

- Menu `#expert/content` mở AuthoringPage sau kiểm tra phiên và vai trò
  CONTENT_EXPERT của App; đường dẫn biên tập cũ tiếp tục hoạt động.
  Điều hướng tổng quan/quy tắc trong trang quản lý quay về không gian chuyên gia.
- `canEditArticle` cho DRAFT/RETURNED/APPROVED; `canManageDraft` giữ
  DRAFT/RETURNED cho sửa mẫu, gửi duyệt và xóa. Có guard tại handler
  gửi/xóa; bài APPROVED chỉ hiện sửa và lưu nháp, cần lưu rồi gửi duyệt.
- Form thông báo thời điểm tạm ẩn là khi lưu thành công. Hủy vẫn chỉ
  điều hướng, không gọi mutation.
- So sánh input sau chuẩn hóa với bản gốc (giữ timestamp nguồn).
  Không đổi thì khóa Lưu và chặn handler; gửi bài nháp không đổi dùng
  bản hiện tại, không PATCH trước submit. Retry sau lỗi submit vẫn dùng
  DraftSaveSession để giữ kết quả lưu đã xác nhận.

## Kiểm tra

- `npm run build --workspace @health/web`: đạt, còn cảnh báo bundle >500 kB.
- `npm run test --workspace @health/web`: 152 test đạt, không lỗi/bỏ qua.
- Cập nhật test quyền trên HTML detail và thêm ca so sánh dữ liệu không đổi,
  khoảng trắng, nội dung và ngày nguồn. Test mẫu hiện có tiếp tục đạt.
- `git diff --check`: đạt.

Log local ở `tests/results/uc123-approved-edit-phase1-{build,tests}.log`.
Chưa nghiệm thu trình duyệt/HTTP toàn luồng TC-15-05. Phase 2 sẽ kiểm tra
mở/hủy, lưu lỗi, lưu thành công, gửi duyệt lại và request thực tế khi không đổi.
Chưa đóng #123, không sửa backend/#58, chưa commit/push.

Commit gợi ý:
`feat(knowledge): UC-15 bổ sung sửa bài đã duyệt từ menu chuyên gia (Refs #123)`.
