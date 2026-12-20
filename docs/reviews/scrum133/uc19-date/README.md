# UC-19 · Đồng nhất ngày lọc thống kê theo dd/mm/yyyy

Kiểm tra lại [ca 19-02](../README.md) ngày 20/12/2026 cho #302, SCRUM-133. Bản trước là `main` tại `cfa01f87`. Bản sau là mã nguồn cùng commit với biên bản này. Edge trên Windows, giao diện React chạy qua Vite, Playwright điều khiển trình duyệt. Phiên quản trị và API thống kê được giả lập với dữ liệu thử. Phép kiểm tra không gọi backend thật.

## Hiển thị và thao tác

| Ca | Thao tác | Mong đợi | Quan sát | Kết quả |
|---|---|---|---|---|
| 19-02 trước sửa | Mở kỳ 17–19/12/2026 trên Edge en-US | Hai ô ngày cùng định dạng với kết quả | Ô đầu hiện 12/17/2026, dòng dưới hiện 17/12/2026 | Chưa đạt |
| 19-02 sau sửa | Mở cùng kỳ ở 1366 px và 360 px, lần lượt với en-US và vi-VN | Ngày đứng trước tháng, không tràn ngang | Cả bốn tổ hợp hiện 17/12/2026 và 19/12/2026 đúng với kết quả, không tràn ngang | Đạt |
| Nhập tay | Nhập 16122026 và 18/12/2026, bấm Xem thống kê | Gửi hai ngày theo ISO | Bắt được `from=2026-12-16&to=2026-12-18`, kết quả hiện 16/12/2026 | Đạt |
| Ngày không hợp lệ | Nhập 31/02/2026, đảo khoảng hoặc bỏ trống ngày đầu | Có thông báo và không gửi truy vấn | Cả ba trường hợp hiện lỗi, số yêu cầu không tăng | Đạt |
| Chọn nhanh và lịch | Bấm 7 ngày gần nhất, mở lịch Từ ngày, nhấn → và Enter | Hiện kỳ 7 ngày, sau đó tăng ngày đầu một ngày | Hiện 7 ngày, ngày đầu chuyển từ 14/12/2026 sang 15/12/2026 | Đạt |

Ảnh chụp vùng thống kê với thiết lập en-US. Chiều rộng ghi dưới đây là chiều rộng cửa sổ.

| Trước sửa · 1366 px | Sau sửa · 1366 px | Sau sửa · 360 px |
|---|---|---|
| ![Ô nhập đảo tháng và ngày](before.png) | ![Hai ô thống nhất với kết quả](after-1366.png) | ![Kết quả trên màn hình hẹp](after-360.png) |

## Kiểm tra tự động

`npm run check` đạt kiểm tra kiểu, 299 bài kiểm thử web, 7 bài kiểm thử hợp đồng và build. Bộ `tests/apps/web/statistics.test.ts` kiểm tra cả ngày nhuận, giá trị sai và ngày dễ nhầm tháng với ngày.
