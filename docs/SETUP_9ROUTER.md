# Kết nối 9Router cho chat

Bản clone có sẵn mã gọi LLM. Bạn cần tự chạy 9Router và kết nối nhà cung cấp của mình. Nếu chỉ thử lộ trình, hoạt động và lời nhắc, cứ giữ `AI_LLM_ENABLED=false`.

## 1. Chạy router trên máy cá nhân

Dùng Node.js 24 và npm như trong [hướng dẫn demo](DEMO.md). Theo [hướng dẫn của 9Router](https://github.com/decolua/9router#readme), mở một terminal riêng và chạy:

```sh
npm install -g 9router
9router
```

1. Mở <http://localhost:20128>. Nếu đổi cổng, thay 20128 trong các ví dụ bên dưới.
2. Vào **Providers**, kết nối nhà cung cấp mà bạn có quyền sử dụng. Chọn mô hình hỗ trợ chat và sao chép đúng mã mô hình hoặc alias do router hiển thị. Tên hiển thị có thể khác mã gọi API.
3. Nếu router yêu cầu xác thực, tạo hoặc lấy khóa truy cập của router. Giữ khóa nhà cung cấp trong 9Router. Không đưa khóa vào frontend, Git, ảnh chụp hay issue.

Giữ router chạy trong lúc thử. Từ máy chủ, mở <http://127.0.0.1:20128/v1/models>. Nếu thấy danh sách mô hình thì API đã phản hồi. Nếu nhận 401, kiểm tra yêu cầu xác thực của router. Bước này chưa kiểm tra khả năng sinh câu trả lời.

## 2. Chỉnh cấu hình của SE214

Ở gốc repo, nếu chưa có `.env`, sao chép `.env.example` thành `.env`. Nếu đã có tệp, sửa các dòng hiện có để giữ nguyên cấu hình khác. Hoàn thành bước chuẩn bị khóa dịch vụ trong [DEMO.md](DEMO.md) trước khi khởi động.

Ví dụ khi FastAPI chạy trong Docker Desktop và 9Router chạy trên máy chủ:

```dotenv
AI_LLM_ENABLED=true
AI_LLM_BASE_URL=http://host.docker.internal:20128/v1
AI_LLM_MODEL=thay-bang-ma-model-tren-router
AI_LLM_API_KEY=
```

Thay mã mô hình và điền khóa router nếu cần. Khi chạy FastAPI trực tiếp cùng máy với router, đổi URL thành `http://127.0.0.1:20128/v1`. Trong container, địa chỉ này trỏ về chính container. Trên Linux có thể cần ánh xạ `host.docker.internal` tới `host-gateway`.

Giữ đuôi `/v1`. [Mã gọi LLM](../services/ai/app/llm.py) tự nối `/chat/completions`. Các biến `TRANSLATE_LLM_*` và `REVIEW_LLM_*` dùng riêng cho tác vụ khác.

## 3. Thử sau khi đổi cấu hình

Với bản demo Docker, chạy lại từ gốc repo:

```sh
docker compose --profile full up --build -d --wait
docker compose --profile full ps
```

Nếu chạy trực tiếp, khởi động lại dịch vụ AI theo [README của FastAPI](../services/ai/README.md). Đăng nhập bằng tài khoản mẫu, mở **Trò chuyện** và gửi một câu hỏi thử không chứa dữ liệu cá nhân. Đối chiếu câu trả lời trên web với lượt gọi thành công đúng mô hình trong 9Router. Lượt gọi có thể tính phí. Nếu ứng dụng chặn câu hỏi trước bước gọi LLM, kiểm tra trạng thái Safety Gate và nguồn đã duyệt theo [DEMO.md](DEMO.md).

| Dấu hiệu | Cách xử lý |
|---|---|
| Không kết nối được từ Docker | Kiểm tra cổng, địa chỉ máy chủ và quyền kết nối từ Docker. Không mở router ra Internet. |
| `LLM_NOT_CONFIGURED` | Kiểm tra cờ bật, URL, mã mô hình và khóa nếu cần. Khởi động lại dịch vụ AI. |
| `LLM_REQUEST_FAILED` | Kiểm tra mã mô hình, quyền truy cập, hạn mức và trạng thái kết nối nhà cung cấp trong router. |
| Muốn chạy lại khi không có router | Đặt `AI_LLM_ENABLED=false` rồi khởi động lại dịch vụ AI. Chat sẽ không gọi mô hình. |
