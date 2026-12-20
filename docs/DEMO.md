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

   Nếu cần thử Google, đặt `GOOGLE_CLIENT_ID` trong `.env` bằng ID của ứng dụng web đã cho phép đúng địa chỉ frontend (ví dụ `http://localhost:5173`). Chạy lại bước 3 sau khi thay đổi. Để trống thì nút Google bị vô hiệu hóa, đăng ký bằng email và OTP vẫn dùng được.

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
- Từ `#home`, mở một bài có nguồn, hồ sơ, chat, lộ trình và nhắc nhở. Kiểm tra `#expert` mở các trang soạn nội dung, quy tắc và kiểm duyệt. Từ `#admin`, mở người dùng, thống kê và nhật ký. Dùng tài khoản người dùng thử lại `#health?view=statistics` để kiểm tra việc chuyển về trang chủ.
- Khi đã cấu hình Google, thử ở `#register` với tài khoản mới. Hủy xác nhận để quay lại biểu mẫu email, thử lại và xác nhận đủ điều khoản hiện hành. Lần đăng nhập tiếp theo phải vào đúng vai trò. Với email đã đăng ký bằng mật khẩu, kiểm tra hướng dẫn đăng nhập bằng email.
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

Bảng dưới liệt kê dữ liệu giả lập do `SEED_SYNTHETIC=true` tạo. Không có dữ liệu bệnh nhân thật.

| Loại                   | Có sẵn                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Bài viết               | Một bài đã duyệt, hiện ở trang tra cứu                                                                                                 |
| Cơ sở y tế             | Cơ sở giả lập, địa chỉ không có thật                                                                                                   |
| Quy tắc cảnh báo       | Bốn quy tắc giả lập để kiểm tra trạng thái. UC-17 không duyệt các quy tắc này.                                                          |
| Mẫu kế hoạch sinh hoạt | Mẫu đã duyệt cho bốn mục tiêu (UC-12)                                                                                                  |

Tài khoản demo ban đầu chưa có hồ sơ, chỉ số hay lộ trình.

Với PostgreSQL chưa có quy tắc nghiệp vụ, backend [khởi tạo 12 quy tắc](../database/README.md#khởi-tạo-quy-tắc-cảnh-báo) ở trạng thái chờ duyệt, kể cả khi tắt dữ liệu giả lập. Nếu đã có quy tắc nghiệp vụ, khởi động lại giữ nguyên dữ liệu. Khi chưa có quy tắc đủ điều kiện, Safety Gate trả `UNAVAILABLE`. Xem [kết quả rà soát và các lỗi cần xử lý](reviews/scrum52/rules-01-12-review-2026-12-12.md) trước khi tổ chức duyệt độc lập qua UC-17.

## Tùy chọn

- **Câu trả lời thật từ LLM:** điền `AI_LLM_ENABLED=true`, `AI_LLM_BASE_URL`, `AI_LLM_MODEL` (và `AI_LLM_API_KEY` nếu cần) trong `.env`, rồi chạy lại bước 3. Router chạy trên máy chủ (host) thì dùng `http://host.docker.internal:<port>/v1`. Để `false` thì không gọi LLM, chat không có câu trả lời từ mô hình.

### Nạp gói dữ liệu M7

Giải nén gói dữ liệu nội bộ của nhóm. Tệp Compose bổ sung gắn hai thư mục đầu vào ở chế độ chỉ đọc. Trỏ chúng tới `normalized/` có `chunks.jsonl` và `articles/`, và `translated/` có `chunks_vi.jsonl` và `db_rows_vi.json`. Ví dụ sau giả sử gói được giải nén vào `.data/m7`.

```bash
M7_NORMALIZED_DIR=.data/m7/normalized M7_TRANSLATED_DIR=.data/m7/translated KNOWLEDGE_INGEST_ENABLED=true \
  docker compose -f compose.yaml -f compose.ingest.yaml --profile full up --build -d --wait
```

Trên PowerShell, đặt ba biến môi trường rồi chạy cùng lệnh Compose.

```powershell
$env:M7_NORMALIZED_DIR = '.data/m7/normalized'
$env:M7_TRANSLATED_DIR = '.data/m7/translated'
$env:KNOWLEDGE_INGEST_ENABLED = 'true'
docker compose -f compose.yaml -f compose.ingest.yaml --profile full up --build -d --wait
```

Giữ cùng tên project (`-p` nếu đã dùng) trong các lệnh khởi động và kiểm tra. Xem nhật ký `backend` và chờ các dòng `Knowledge ingest: articles` và `Knowledge ingest: chunks` trước khi kiểm tra hàng đợi duyệt. Lượt nạp lại cùng bộ tệp phải giữ nguyên số bản ghi. Để bỏ cấu hình nạp ở lần khởi động sau, dùng lại lệnh Compose ở bước 3 với cùng project.

Các đoạn mới vào hàng đợi ở trạng thái `DRAFT`. RAG chỉ đọc đoạn và bài chứa đoạn đã qua UC-17, với bản dịch hợp lệ và nguồn đủ điều kiện. Cấu hình Compose này chỉ nạp bài và đoạn tài liệu. Xem [hướng dẫn loader](../backend/src/main/knowledge/ingest/README.md) nếu cần nhập riêng lịch sử duyệt đã xác minh.

## Dừng và làm lại

```bash
docker compose --profile full down       # dừng, giữ dữ liệu
docker compose --profile full down -v    # dừng và xóa database của máy này để dựng lại từ đầu
```

Chỉ dùng `-v` trên máy demo của chính mình.
