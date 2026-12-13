# UC-15 — Kiểm tra giao diện #123

Chạy từ gốc repo với Node 24, Docker Desktop, Edge và Playwright Core.
Không gọi LLM. Mọi dữ liệu tạo có nhãn `[TEST]` và nguồn `example.invalid`.

## Backend/PostgreSQL thật

```powershell
docker compose -f tests/browser/uc123/compose.yaml up --build -d --wait
npm.cmd run check
node tests/browser/uc123/smoke.mjs
docker compose -f tests/browser/uc123/compose.yaml stop
```

Runner dùng Vite port **5178**, proxy tới backend **4014**. Compose project
`uc123-phase4` có database/volume/tài khoản riêng. Mật khẩu trong Compose chỉ
là fixture local. Script đăng nhập trực tiếp qua API do màn hình đăng nhập
thuộc issue khác; cookie đó được dùng cho thao tác UI thật.

`smoke.mjs` tạo bài và mẫu, gửi duyệt, trả lại/duyệt bằng API UC-17,
đối chiếu UC-10/UC-12, xác nhận xóa và quyền USER. Chỉ **một lỗi submit 503**
được giả lập để kiểm tra thử lại không tạo trùng; các thao tác còn lại đi qua
backend và PostgreSQL. Hai fixture SQL tạo mẫu thiếu điều kiện và mẫu đang
được lộ trình sử dụng, chỉ trong database riêng này. Script không quản lý
container trong lúc chạy; đợi Compose healthy trước khi chạy.

Có thể dùng image backend sẵn có bằng cách đặt `UC123_BACKEND_IMAGE` rồi
chạy `up --no-build -d --wait`, sau khi đã đối chiếu source/migration với
mốc build của image. Lượt nghiệm thu phase 4 dùng `uc143-phase1-backend`
vì source backend/database/config không đổi từ `e1f4850`; xem báo cáo phase 4.
Không chạy build/typecheck cùng lúc với runner vì build contracts có thể
kích hoạt HMR và làm gián đoạn thao tác trình duyệt.
Runner giãn cách API request 600 ms (tối đa 100/phút), tuân thủ giới hạn
120/phút/IP trong `docs/API.md`. Mỗi lượt mất khoảng 1–2 phút. Không chạy
nhiều runner thật cùng lúc hoặc dùng chung backend đang có request khác.

## Các lỗi giả lập

```powershell
node tests/browser/uc123/faults.mjs
```

Không cần backend; dùng port **5179**. Bao gồm 400/401/403/404/409/503,
lỗi mạng, khóa thao tác lặp, Escape/Hủy và dialog trên mobile.

Runner mặc định tái sử dụng Playwright Core local ở
`tests/results/uc143-runtime/node_modules/playwright-core`. Có thể trỏ tới
bản cài khác bằng `PLAYWRIGHT_CORE_PATH` (đường dẫn tuyệt đối tới package).
Cả hai script đóng browser/Vite khi kết thúc; JSON và ảnh ghi vào
`tests/results/uc123-phase4/` (gitignore). Môi trường thật giữ volume riêng
để xem lại bằng chứng; lệnh `stop` không xóa dữ liệu.
