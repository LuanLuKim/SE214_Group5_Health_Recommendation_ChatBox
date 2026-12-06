# Môi trường demo

Dựng môi trường demo trên một máy có Docker, dùng PostgreSQL thật (`DATA_MODE=postgres`), có tài khoản đăng nhập được cho cả 4 vai trò và dữ liệu mẫu. Môi trường này dùng cho kiểm thử chung và buổi demo. Không dùng nó để triển khai công khai; triển khai thật xem [DEPLOY.md](DEPLOY.md). Môi trường phát triển hằng ngày xem [SETUP.md](SETUP.md).

## Cần có

- Docker Desktop (Windows, macOS) hoặc Docker Engine có plugin Compose.
- Node.js 24 và npm 11, để chạy frontend.
- Không cần JDK, Maven hay Python: backend, dịch vụ AI và dịch vụ thống kê đều chạy trong container.

## Các bước

1. Lấy code mới nhất của `main`, rồi chép file cấu hình mẫu:

   ```bash
   git switch main && git pull
   cp .env.example .env
   ```

2. Điền các biến sau trong `.env`. Mật khẩu do người dựng tự đặt, dài 12–72 byte, không gửi lên repo hay nhóm chat công khai.

   | Biến                                        | Giá trị                       |
   | ------------------------------------------- | ----------------------------- |
   | `ADMIN_BOOTSTRAP_ENABLED`                   | `true`                        |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD`             | Tài khoản Quản trị viên       |
   | `DEMO_ACCOUNTS_ENABLED`                     | `true`                        |
   | `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD`     | Tài khoản Người dùng          |
   | `DEMO_EXPERT_EMAIL`, `DEMO_EXPERT_PASSWORD` | Tài khoản Chuyên gia nội dung |

   Ba email phải khác nhau. Có thể dùng tên miền `.test`, ví dụ `nguoidung@demo.test`, vì demo không gửi mail tới các địa chỉ này.

3. Chạy database, backend, dịch vụ AI và dịch vụ thống kê:

   ```bash
   docker compose --profile full up --build -d --wait
   ```

   Khi khởi động, backend tự chạy migration (Flyway), nạp dữ liệu mẫu `database/seeds` (`SEED_SYNTHETIC=true` đã đặt sẵn trong `compose.yaml`) rồi tạo ba tài khoản ở bước 2. Chạy lại lệnh này không nhân đôi dữ liệu và không đổi mật khẩu đã tạo.

4. Chạy frontend ở cửa sổ khác:

   ```bash
   npm ci
   npm run dev
   ```

5. Mở <http://localhost:5173>.

## Kiểm tra nhanh

- <http://127.0.0.1:4000/healthz> trả JSON có `"status":"ok"`.
- `docker compose --profile full ps`: bốn container đều `healthy`.
- Đăng nhập được bằng ba tài khoản ở bước 2. Khách thì không cần đăng nhập.
- Trang Kiến thức có bài mẫu và cơ sở y tế mẫu.

## Tài khoản theo vai trò

| Vai trò             | Có từ đâu                                  | Quyền chính                                              |
| ------------------- | ------------------------------------------ | -------------------------------------------------------- |
| Khách               | Không cần tài khoản                        | Tra cứu kiến thức, đăng ký                               |
| Người dùng          | `DEMO_USER_*`                              | Hồ sơ sức khỏe, chỉ số, chat, lộ trình, nhắc nhở         |
| Chuyên gia nội dung | `DEMO_EXPERT_*` (có cả vai trò Người dùng) | Bài viết, mẫu kế hoạch, quy tắc cảnh báo, duyệt nội dung |
| Quản trị viên       | `ADMIN_*`                                  | Người dùng, vai trò, quyền, thống kê hệ thống            |

Tài khoản Người dùng và Chuyên gia được ghi sẵn đồng ý điều khoản (phiên bản `TERMS_VERSION`, mặc định `v1`), nên dùng chat ngay được. Mỗi lần tạo tài khoản đều ghi một dòng `DEMO_ACCOUNT_BOOTSTRAPPED` vào nhật ký quản trị. Nếu email đã thuộc một tài khoản không có đủ vai trò tương ứng, backend dừng khởi động thay vì tự đổi quyền của tài khoản đó.

## Dữ liệu mẫu

Toàn bộ là dữ liệu giả lập, có nhãn `[TEST]` hoặc tên miền `example.invalid`. Không có dữ liệu bệnh nhân thật.

| Loại                   | Có sẵn                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Bài viết               | Một bài đã duyệt, hiện ở trang tra cứu                                                                                                 |
| Cơ sở y tế             | Cơ sở giả lập, địa chỉ không có thật                                                                                                   |
| Quy tắc cảnh báo       | Bốn quy tắc ở trạng thái nháp, chờ duyệt, bị trả lại; không quy tắc nào đã duyệt. Chuyên gia duyệt ngay trong buổi demo (UC-16, UC-17) |
| Mẫu kế hoạch sinh hoạt | Mẫu đã duyệt cho bốn mục tiêu (UC-12)                                                                                                  |

Tài khoản demo bắt đầu trống: chưa có hồ sơ, chỉ số hay lộ trình, để buổi demo nhập từ đầu.

## Tùy chọn

- **Câu trả lời thật từ LLM:** điền `AI_LLM_ENABLED=true`, `AI_LLM_BASE_URL`, `AI_LLM_MODEL` (và `AI_LLM_API_KEY` nếu cần) trong `.env`, rồi chạy lại bước 3. Router chạy trên máy chủ (host) thì dùng `http://host.docker.internal:<port>/v1`. Để `false` thì không gọi LLM, chat không có câu trả lời từ mô hình.
- **Dữ liệu M7 thật cho RAG:** chưa có. #209 đã bổ sung schema V025, `JdbcKnowledgeRetriever` và bean handler CHUNK trong profile `postgres`. Chỉ chunk đã duyệt, có bài cha đã duyệt/xác minh, bản dịch hợp lệ và không mang cờ bị loại mới được truy xuất. API/hàng đợi CHUNK được tích hợp tiếp trong #58; bước nạp dữ liệu thật sẽ bổ sung vào tài liệu này (#50). Bật LLM không tự tạo hoặc duyệt chunk.

## Dừng và làm lại

```bash
docker compose --profile full down       # dừng, giữ dữ liệu
docker compose --profile full down -v    # dừng và xóa database của máy này để dựng lại từ đầu
```

Chỉ dùng `-v` trên máy demo của chính mình.
