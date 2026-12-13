# UC-15 — Nghiệm thu sửa bài đã duyệt #123, phase 2

Ngày 13/12/2026. Nền `5ab7e4f`, nhánh
`123-uc-15-giao-dien-man-hinh-quan-ly-bai-vie`.

## Phạm vi và bằng chứng

Runner mới `tests/browser/uc123/approved-edit.mjs` dùng Edge, giao diện React,
backend Spring Boot và PostgreSQL thật trong Compose project riêng
`uc123-approved-edit`. API và database dùng fixture `[TEST]`/`example.invalid`,
không gọi LLM hay ingest. Không thay đổi runtime trong phase này.

| Kiểm tra          | Kết quả được đối chiếu                                                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu chuyên gia   | Phiên thật; menu `#expert/content` mở danh sách quản lý có thao tác tạo bài                                                                                      |
| Mở/hủy            | Mở bài APPROVED, sửa tiêu đề rồi hủy: không có mutation knowledge; row authoring và API công khai không đổi                                                      |
| Không đổi         | Lưu bị khóa với giá trị gốc/khoảng trắng; gọi `requestSubmit()` trực tiếp vẫn không PATCH                                                                        |
| Lưu lỗi           | Thiếu tiêu đề không PATCH; chèn 503 giữ dữ liệu nhập và bài công khai; chèn CONTENT_CHANGED 409 giữ form, khóa ghi lại và giữ row cũ                             |
| Lưu thành công    | Một PATCH thật giữ ID/createdBy/createdAt, tăng revision, về DRAFT, xóa metadata xác minh/gửi duyệt; public detail trả 404                                       |
| Gửi duyệt lại     | Mở nháp vừa lưu, gửi nội dung không đổi không PATCH dư; PENDING_REVIEW vẫn 404; API UC-17 trả lại → UI gửi lại → API duyệt lại công khai cùng ID với tiêu đề mới |
| Giới hạn thao tác | Bài APPROVED chỉ sửa; PENDING_REVIEW không sửa; mẫu APPROVED mở link edit trực tiếp vẫn không form/sửa/gửi/xóa và không mutation mẫu                             |
| Mobile            | Editor APPROVED ở 390×844 không tràn ngang, giữ chặn lưu khi không đổi                                                                                           |

503/409 được **giả lập tại trình duyệt**, không dùng để chứng minh backend
rollback. Bằng chứng lỗi storage/revision, đồng thời và chunk/RAG thật nằm ở
[backend #45 phase 2](uc45-approved-edit-phase2-2026-12-13.md).
Các thao tác lưu/gửi/quyết định duyệt/đọc còn lại đi qua API thật.
Quyết định duyệt được gọi bằng API UC-17, không nghiệm thu màn hình duyệt #124.

## Môi trường và cách chạy

Xem [hướng dẫn runner](../../tests/browser/uc123/README.md).

- `npm run check`, Node **24.24.0**: typecheck, **152 test web + 7 test
  contracts**, production build đạt. Còn cảnh báo bundle >500 kB.
- Runner Edge **159.0.4402.55**, Node **24.24.0**: **PASS**, 8 nhóm kiểm tra,
  không lỗi JavaScript trình duyệt. Ba PATCH được ghi nhận: hai lỗi chèn
  503/409 và một lưu thật; sau đó chỉ hai POST submit, không PATCH dư.
- Đã xem ảnh editor mobile và lỗi lưu desktop; nội dung nhập, cảnh báo
  tạm ẩn, trạng thái Đã duyệt và thông báo lỗi hiển thị đúng.
- `git diff --check`: đạt.

Backend đóng gói từ mã hiện tại bằng
`mvn.cmd -B -o -f backend/pom.xml -DskipTests package`: BUILD SUCCESS.
Không chạy lại toàn suite backend đã nghiệm thu ở #45.
Do dependency Docker build trước đây tải chậm, lượt local dùng runtime base
`uc143-phase1-backend:latest` rồi **thay toàn bộ JAR, database và config**
bằng artifact/mã hiện tại qua Dockerfile local trong `tests/results/`.
Không dùng JAR cũ làm bằng chứng cho contract #252.

- Image kiểm thử: `uc123-approved-edit-backend`, SHA
  `32cedf4a7722dcf8071195a72bba4257f68c5223dbf6e383c92cfe75414bdef3`.
- SHA-256 JAR:
  `d30e59badd88ba22189994c7ede4697a521f77be9c087eddba279fcb9eeadf1d`.
- Backend port 4014, Vite 5178; pacing 600 ms/request để tuân thủ 120/phút/IP.
- Database/volume riêng; dừng project kiểm thử sau khi chạy, giữ fixture để đối chiếu.

Kết quả local (gitignore):

- `tests/results/uc123-approved-edit-check-node24.log`.
- `tests/results/uc123-approved-edit-backend-package.log`.
- `tests/results/uc123-approved-edit-image.log` và `uc123-approved-edit-compose.log`.
- `tests/results/uc123-approved-edit-browser-node24.log`.
- `tests/results/uc123-approved-edit-phase2/results.json` và ảnh PNG.

## Kết luận phạm vi

TC-15-05 được nghiệm thu bằng luồng giao diện/API trên cùng ID, kết hợp
backend #45 đã nghiệm thu. Các phần UC-15 trước đó được ghi tại
[phase 4](uc123-phase4-2026-12-13.md); báo cáo này bổ sung phần sửa bài APPROVED
còn thiếu trong báo cáo đó, không chạy lại hoặc thay đổi kết quả các UC khác.
Không cần sửa runtime #58. Chưa commit/push; chờ Giang kiểm tra kết quả.

Commit gợi ý:
`test(knowledge): UC-15 nghiệm thu giao diện sửa bài đã duyệt (Closes #123)`.
