# UC-10 — Bộ kiểm thử trình duyệt #143

Phạm vi theo issue #143, TC-10-01…06 trong [bộ test case](TEST_CASES_19_UC.md),
[kế hoạch kiểm thử](KE_HOACH_KIEM_THU.md) và [API](../API.md).
Vai trò: khách chưa đăng nhập. Chạy trên nhánh issue đã đồng bộ main; ghi commit
và thay đổi chưa commit vào bằng chứng. Không dùng kết quả fixture để nghiệm thu bài thật của #142.

## Ma trận yêu cầu

| Mã #143 | Tham chiếu       | Thao tác / kỳ vọng                                                                       | Phase                   |
| ------- | ---------------- | ---------------------------------------------------------------------------------------- | ----------------------- |
| WEB-01  | TC-10-01         | Tìm từ khóa có kết quả; tiêu đề, chủ đề, nguồn, ngày cập nhật khớp API                   | 1 chạy thử; 2 đầy đủ    |
| WEB-02  | Issue #143       | Chọn chủ đề riêng và kết hợp từ khóa; kết quả đúng bộ lọc                                | 2                       |
| WEB-03  | Issue #143       | Đổi trang tiến/lùi; dữ liệu đúng offset, không lặp/mất bài; biên đầu/cuối                | 2                       |
| WEB-04  | TC-10-02         | Mở chi tiết, nội dung/nguồn/ngày xác minh đúng API, không có nút sửa; quay lại danh sách | 1 mở chi tiết; 2 đầy đủ |
| WEB-05  | TC-10-03         | Tìm không khớp; thông báo rỗng, đổi từ khóa tìm lại được                                 | 2                       |
| WEB-06  | TC-10-04         | Link bài DRAFT/RETURNED/RETIRED: không hiện nội dung; có đường quay lại                  | 2                       |
| WEB-07  | Issue #143       | Bài đang công khai chuyển RETIRED trong DB kiểm thử; mở lại chi tiết báo không tìm thấy  | 2                       |
| WEB-08  | TC-10-05         | Ngắt backend, tìm/mở chi tiết: lỗi dễ hiểu; bật lại, thử lại thành công                  | 2                       |
| WEB-09  | TC-10-06, NFR-15 | Chrome/Edge/Firefox × 1280px/360px: thao tác được, đọc được, không tràn ngang            | 3                       |

Phase 3 chạy lại WEB-01…08 trên sáu tổ hợp của WEB-09. Mỗi kết quả ghi
Đạt/Không đạt/Chặn; có phiên bản browser, viewport, commit, bước tái hiện và ảnh/log.
Đây là phần UC-10 của TC-COMP-01; không kết luận metric M-12 toàn dự án.

## Môi trường và dữ liệu

Các file chạy lại nằm ở `tests/browser/uc143/`. Compose dùng project
`uc143-phase1`, volume và network riêng, PostgreSQL 17, backend build từ code hiện tại.
Không xuất cổng database; backend chỉ ở `127.0.0.1:4013`, Vite tạm ở `127.0.0.1:5175`.
Không bật loader M7, seed chung hoặc bootstrap tài khoản. Hai dịch vụ db/backend
đủ cho API công khai UC-10; đây không phải nghiệm thu toàn stack.

`fixtures.sql` dùng ID cố định `14300000-0000-4000-8000-000000000001`…`000000000027`:

| Nhóm  | Dữ liệu                      |
| ----- | ---------------------------- |
| 01…21 | APPROVED, chủ đề A           |
| 22…24 | APPROVED, chủ đề B           |
| 25    | DRAFT, chưa có ngày xác minh |
| 26    | RETURNED                     |
| 27    | RETIRED                      |

Tất cả có `[TEST]`, `is_synthetic=true`, nguồn `example.invalid`, nội dung giả lập.
24 bài công khai vượt giới hạn mặc định 20; chủ đề A cũng vượt một trang.
Script upsert khôi phục trạng thái fixture khi chạy lại; không dùng script với DB khác.
WEB-07 dùng bài 24, khôi phục bằng prepare trước lần chạy kế tiếp.

## Chạy phase 1 (PowerShell, từ gốc repository)

Cần Docker đang chạy, Node 24/npm 11 theo SETUP.md và Microsoft Edge.
`playwright-core` chỉ điều khiển Edge đã cài, không cài browser tự động.

```powershell
npm ci
npm run build -w @health/contracts
# Cài runtime riêng vào thư mục bằng chứng bị gitignore, không sửa lockfile dự án.
npm install --prefix tests/results/uc143-runtime --no-save --package-lock=false playwright-core@1.57.0
powershell -NoProfile -File tests/browser/uc143/prepare.ps1
node tests/browser/uc143/smoke.mjs
```

Nếu đã có playwright-core, có thể đặt `PLAYWRIGHT_CORE_PATH` thành đường dẫn
module đó thay cho bước cài runtime. Script tự mở/đóng Vite và Edge, dùng context
không đăng nhập, không chặn request để trả JSON fixture. Kết quả/ảnh nằm trong
`tests/results/uc143-phase1/` (gitignore). Lỗi trả exit code 1.

Chạy lại prepare hai lần phải giữ số bài: APPROVED=24, DRAFT=1, RETURNED=1,
RETIRED=1. Khi xong, dừng container và giữ volume để có thể kiểm tra:

```powershell
docker compose -p uc143-phase1 -f tests/browser/uc143/compose.yaml stop
```

## Điều kiện nghiệm thu

### Chạy phase 3

Dùng Node 24/npm 11; có thể đặt đường dẫn Node portable vào PATH của cửa sổ
PowerShell hiện tại. Bộ chạy Selenium dùng Chrome for Testing Stable, Firefox
Stable do Selenium Manager tải vào `tests/results/uc143-runtime/selenium-cache`,
và Edge đã cài trên máy. Không dùng Chromium hoặc Firefox đã sửa của Playwright
để thay thế kết quả các bản phát hành này. Lần đầu cần Internet để lấy browser/driver.

```powershell
node --version
npm --version
npm install --prefix tests/results/uc143-runtime --no-save --package-lock=false selenium-webdriver@4.51.0 playwright-core@1.57.0
npm run check
powershell -NoProfile -File tests/browser/uc143/prepare.ps1
node tests/browser/uc143/matrix.mjs
docker compose -p uc143-phase1 -f tests/browser/uc143/compose.yaml stop
```

Chạy tuần tự vì các ca chủ động dừng/khởi động cùng backend. Kết quả nằm ở
`tests/results/uc143-phase3/results.json`, ảnh từng ca có browser và chiều rộng
trong tên file; lỗi có stack và ảnh tại thời điểm thất bại. Báo cáo ghi innerWidth
thực tế, không suy ra viewport từ kích thước cửa sổ. Không có session đăng nhập.

### Tiêu chí

Phase 1: ma trận và dữ liệu sẵn sàng, nạp lại không nhân đôi, Edge tìm và mở
đúng bài qua API Docker, bằng chứng ghi kết quả thực tế. Phase 2 mới triển khai
đầy đủ các luồng còn lại. Phase 3 mới nghiệm thu ba trình duyệt và hai viewport;
không dùng Chromium để ghi đạt Chrome hoặc dùng một browser thay cho browser còn thiếu.
Ca chưa chạy ghi Chặn/chưa chạy cùng lý do, không tính là Đạt.
