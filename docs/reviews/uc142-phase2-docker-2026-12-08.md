# UC-10 — Nghiệm thu phân biệt dữ liệu với Docker (#142, phase 2)

Ngày kiểm tra: **08/12/2026**. Nhánh `142-ui-uc-10-phan-biet-bai-du-lieu-that-va-b`, commit ứng dụng `1b66bab` (phase 1).

**Kết luận:** 12 ca kiểm tra giao diện với backend Docker đạt. Chưa đủ bằng chứng đóng #142: database local chỉ có seed tổng hợp, chưa có bài thật đã duyệt để xác nhận yêu cầu dữ liệu thật phụ thuộc #50.

## Phạm vi và môi trường

- Yêu cầu: [#142](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/142), [API UC-10](../API.md), [TC-10](../testing/TEST_CASES_19_UC.md), [hướng dẫn demo](../DEMO.md).
- PostgreSQL: Docker Compose hiện có, PostgreSQL **17.11**, Flyway áp dụng thành công tới **V026**. Backend, database, AI và stats đều healthy sau khi build/start.
- Chế độ postgres: frontend `http://127.0.0.1:5173`, proxy `/api` tới backend Docker `http://127.0.0.1:4000`.
- Chế độ mock: một container backend tạm từ cùng image, `DATA_MODE=mock`, cổng `4001`; frontend Vite tạm ở `5174`, proxy `/api` tới `4001`. Tắt bootstrap tài khoản và loader trên container tạm.
- Trình duyệt: **Microsoft Edge 158.0.4370.61**, Playwright Core **1.57.0**, headless, múi giờ `Asia/Bangkok`; viewport desktop **1280×920**, mobile **360×800**.
- Node local **22.19.0**, npm **11.7.0**. Đây là môi trường kiểm tra local; cấu hình chuẩn Node 24 của CI vẫn theo [SETUP.md](../SETUP.md).
- Browser gọi API qua proxy tới container, không chặn request để trả JSON fixture. Không đăng nhập hoặc gửi request ghi nội dung trong lượt nghiệm thu.

## Dữ liệu đã kiểm tra

Truy vấn chỉ đọc trên database trước và sau lượt browser cho cùng số đếm:

| Dữ liệu                         | Số bài | Có ngày xác minh |
| ------------------------------- | ------ | ---------------- |
| `is_synthetic=true`, `APPROVED` | 1      | 1                |
| `is_synthetic=true`, `DRAFT`    | 1      | 0                |
| Bài thật đủ điều kiện công khai | **0**  | **0**            |

Bài công khai dùng kiểm tra là seed `00000000-0000-4000-8000-000000000010`, có tiêu đề `[TEST]`, nguồn `Synthetic fixture`, URL `https://example.invalid/articles/sleep`. Ngày xác minh API trả `2026-10-29T00:00:00.000Z`, giao diện hiển thị **29/10/2026**.

Trong postgres, ngày cập nhật bài là `2026-12-06T08:50:38.951Z`, giao diện hiển thị **06/12/2026**; ngày xác minh vẫn **29/10/2026**. Trong mock, ngày cập nhật và xác minh cùng **29/10/2026**. Kết quả đối chiếu dùng từng trường API, không suy ra ngày xác minh từ ngày cập nhật.

Chế độ postgres trả `meta.status=DATABASE_RESULTS` cho seed `[TEST]`; nhãn thử nghiệm vẫn hiện trên từng bài ở cả danh sách và chi tiết. Trạng thái database không được xem là bằng chứng bài đó là dữ liệu thật.

## Kết quả browser với API Docker

Mỗi ô Đạt dưới đây là một ca trong `live-results.json`, tổng **12/12**:

| Ca kiểm tra                                                                      | Postgres / `DATABASE_RESULTS` | Mock / `SYNTHETIC_DATA` |
| -------------------------------------------------------------------------------- | ----------------------------- | ----------------------- |
| Danh sách desktop: nhãn thử nghiệm, nguồn, ngày cập nhật/ngày xác minh khớp API  | Đạt                           | Đạt                     |
| Chi tiết desktop: tiêu đề, nhãn, nguồn/URL, ngày cập nhật/ngày xác minh khớp API | Đạt                           | Đạt                     |
| Danh sách mobile 360px: cùng thông tin, không tràn ngang                         | Đạt                           | Đạt                     |
| Chi tiết mobile 360px: cùng thông tin, không tràn ngang                          | Đạt                           | Đạt                     |
| Tìm không có kết quả: thông báo rỗng, không hiện nhãn của bài cũ                 | Đạt                           | Đạt                     |
| Mở ID không tồn tại: API 404, thông báo phù hợp, không hiện nội dung/nhãn bài    | Đạt                           | Đạt                     |

Trong cả hai viewport, luồng danh sách → chi tiết → về danh sách giữ nhãn thử nghiệm. Icon sách và dấu cộng tải từ file local, kích thước hiển thị 24×24px, có kích thước ảnh gốc khác 0. Không ghi nhận lỗi JavaScript chưa được xử lý. Đã xem 8 ảnh chụp danh sách/chi tiết của cả hai chế độ; thông tin bổ sung đọc được trên desktop/mobile.

Các trường hợp bài database không có `[TEST]`, danh sách có cả bài có/không có `[TEST]`, metadata thiếu/không nhận diện và ngày xác minh không hợp lệ đã được kiểm tra bằng test tự động ở phase 1. Những test dùng fixture tổng hợp, không thay thế nghiệm thu bài thật với Docker.

## Bằng chứng local

Thư mục `tests/results/uc142-phase2/` được gitignore, cùng cách lưu bằng chứng của các phase trước:

| File                                          | Nội dung                                                    |
| --------------------------------------------- | ----------------------------------------------------------- |
| `docker-start.log`, `docker-status.log`       | Build/start và trạng thái healthy của stack                 |
| `data-check.sql`, `data-check.log`            | Truy vấn chỉ đọc, phiên bản PostgreSQL, số bài và migration |
| `verify-live.cjs`                             | Script Playwright chạy browser với API Docker               |
| `browser-smoke.log`, `live-results.json`      | 12 kết quả đạt, phiên bản browser và metadata đối chiếu     |
| `postgres-{list,detail}-{desktop,mobile}.png` | 4 ảnh giao diện với backend postgres                        |
| `mock-{list,detail}-{desktop,mobile}.png`     | 4 ảnh giao diện với backend mock                            |
| `mock-web.mjs`                                | Cấu hình proxy Vite tạm phục vụ backend mock                |

Các file bằng chứng chỉ có trên máy chạy kiểm tra; báo cáo này là bản tóm tắt được đưa vào Git.

## Cách chạy lại trên máy nghiệm thu

Từ gốc repo, theo cấu hình Docker/Node trong [DEMO.md](../DEMO.md):

```powershell
docker compose --profile full up -d --build --wait
docker compose --profile full ps
npm run dev
```

Frontend postgres dùng cổng 5173. Để kiểm tra backend mock song song:

```powershell
docker compose --profile full run --no-deps -d --rm --name uc142-phase2-mock-backend -p 127.0.0.1:4001:4000 -e DATA_MODE=mock -e ADMIN_BOOTSTRAP_ENABLED=false -e DEMO_ACCOUNTS_ENABLED=false -e KNOWLEDGE_INGEST_ENABLED=false backend
```

Trên máy đã có các file bằng chứng, chạy `node tests/results/uc142-phase2/mock-web.mjs` trong cửa sổ khác, đợi health của cả hai backend trả 200, rồi chạy:

```powershell
node tests/results/uc142-phase2/verify-live.cjs
Get-Content -Raw tests/results/uc142-phase2/data-check.sql | docker compose exec -T db sh -c 'exec psql -U $POSTGRES_USER -d $POSTGRES_DB'
```

Script local dùng đường dẫn Playwright Core và Edge trên máy nghiệm thu; cần chỉnh đường dẫn tương ứng khi chuyển máy. Có thể thực hiện thủ công các ca trong bảng kết quả bằng API public và giao diện `/#knowledge`. Sau kiểm tra, dừng Vite tạm ở 5174 và `docker stop uc142-phase2-mock-backend`; container tạm tự xóa nhờ `--rm`.

## Phần còn chờ trước khi đóng #142

- Có database hoặc gói dữ liệu M7 thật từ #50; một bài thật đã được chuyên gia duyệt, có nguồn và ngày xác minh, đủ điều kiện xuất hiện qua API UC-10. Hướng dẫn nạp ở [DEMO.md](../DEMO.md#nạp-gói-dữ-liệu-m7); nạp dữ liệu không đồng nghĩa đã duyệt.
- Chạy lại danh sách và chi tiết với bài đó: API trả `DATABASE_RESULTS`, tiêu đề không có `[TEST]`, nhãn “Bài viết đã duyệt”, nguồn và ngày xác minh đúng API, không có chú thích dữ liệu thử nghiệm dành cho bài đó.
- Ghi bằng chứng bài thật vào báo cáo này rồi mới kết luận đủ điều kiện đóng #142. Lượt kiểm tra hiện tại không tạo hoặc tự duyệt bài thật để thay thế dữ liệu còn thiếu.

Kiểm thử tương thích đầy đủ Chrome/Edge/Firefox thuộc #143. Kết quả Edge trong báo cáo này phục vụ tiêu chí hiển thị dữ liệu của #142.

## Bổ sung theo change request PR #225 — 08/12/2026

Lượt kiểm tra bổ sung dùng commit nền `51383e8` cùng thay đổi theo review trong working tree, chưa commit.

Toàn bộ `mvn -B -f tests/results/uc142-review-check/backend/pom.xml verify` đạt **438 test, 0 lỗi, 0 bỏ qua**, `BUILD SUCCESS`, exit code 0. Bản sao kiểm thử tách output Maven khỏi IDE. Surefire vẫn ghi thông báo chờ JVM tắt 30 giây sau `System.exit(0)`, tương tự lượt nghiệm thu backend UC-17; kết quả tổng hợp không có test thất bại.

Review phát hiện bài có `is_synthetic=true` nhưng thiếu `[TEST]` trong tiêu đề bị gắn nhãn đã duyệt khi API trả `DATABASE_RESULTS`. Bản sửa bổ sung `isSynthetic: boolean` vào cả API danh sách và chi tiết, DTO Java và contract TypeScript; chế độ mock trả `true`. Hai màn hình lấy cờ này từ từng bài, đồng thời giữ nhận diện theo `SYNTHETIC_DATA` và dấu `[TEST]` trong tiêu đề. Không có migration mới; dùng cột `knowledge.articles.is_synthetic` hiện có.

Kiểm tra bổ sung dùng project Docker **`uc142-review`**, với volume/database riêng. Hai bản ghi có cùng tiêu đề **“Bài kiểm tra cờ tổng hợp”**, đều thiếu `[TEST]`, đã duyệt và có ngày xác minh; cờ lần lượt là `true` và `false`. Cả hai đều chứa văn bản giả lập và nguồn `example.invalid`. Bản ghi cờ `false` mô phỏng nhánh dữ liệu thật trong môi trường kiểm thử, không phải bài thật đã được chuyên gia nghiệm thu từ #50.

| Kiểm tra bổ sung                  | Kết quả                                                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                   | Đạt: 101 web test, 7 contract test, typecheck và production build                                                                            |
| Test API PostgreSQL               | `PostgresModeTest.publicArticlesExposeSyntheticFlagsIndependentlyOfTheirTitles` đối chiếu cờ `true`/`false` trong JSON danh sách và chi tiết |
| Test API client → giao diện       | `article-data-api.test.ts`: hai bài cùng tiêu đề thiếu `[TEST]`, cờ khác nhau, hiển thị đúng nhãn ở danh sách và chi tiết                    |
| Browser → API Docker → PostgreSQL | **6/6 ca đạt** trên Edge, gồm danh sách hai bài và chi tiết từng bài ở desktop 1280px/mobile 360px                                           |

Ở cả hai kích thước, bản ghi cờ `true` hiển thị **“Dữ liệu thử nghiệm tổng hợp · [TEST]”**, bản ghi cờ `false` hiển thị **“Bài viết đã duyệt”**. Nguồn và ngày xác minh khớp API; không tràn ngang hoặc có lỗi JavaScript chưa được xử lý. Không chặn request browser để trả fixture JSON.

Bằng chứng local bổ sung nằm trong `tests/results/` (gitignore): `uc142-review-web.log`, `uc142-review-verify.log`, `uc142-review-docker.log`, `uc142-review-live.log`; thư mục `uc142-review-browser/` chứa `results.json` và 6 ảnh chụp. `uc142-review-fixtures.sql` và `uc142-review-live.cjs` lưu dữ liệu/script dùng cho lượt kiểm tra riêng này. Nạp file SQL bằng `docker compose -p uc142-review cp` rồi `psql -f` để giữ nguyên UTF-8 trên PowerShell.

Điều kiện nghiệm thu bài thật ở phần trước vẫn còn hiệu lực. PR dùng **`Refs #142`**; giữ issue mở tới khi đối chiếu được bài thật đã duyệt từ #50. CI và review lại cần chạy trên commit đã push chứa bản sửa này; kết quả local không thay thế kết quả CI của commit đó.
