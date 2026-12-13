# Kế hoạch kiểm thử

Kế hoạch kiểm thử cho bản nộp của nhóm 5 (SCRUM-54, #64): kiểm thử chức năng 19 UC, các yêu cầu phi chức năng (NFR) và các metric M-01 đến M-12. Test case từng UC ở [TEST_CASES_19_UC.md](TEST_CASES_19_UC.md). Định nghĩa metric và ngưỡng lấy từ [PROJECT_CONTEXT.md](../requirements/PROJECT_CONTEXT.md) mục Metrics; đặc tả UC lấy từ [Dac_ta_Use_Case_chuan_hoa_19_UC.docx](../requirements/Dac_ta_Use_Case_chuan_hoa_19_UC.docx).

## 1. Phạm vi

**Trong phạm vi**

- Luồng chính, luồng phụ và ngoại lệ của 19 UC, chạy trên giao diện web.
- Kiểm tra quyền ở máy chủ cho cả 4 vai trò: Khách, Người dùng, Chuyên gia nội dung, Quản trị viên.
- Các NFR có trong đặc tả UC: thời gian phản hồi, kiểm tra dữ liệu, bảo mật, quyền riêng tư, an toàn nội dung, giao diện tiếng Việt.
- Các metric M-01 đến M-12 (mục 6).

**Ngoài phạm vi**

- Độ chính xác y khoa của nội dung. Nhóm chỉ kiểm tra hệ thống dùng đúng nội dung **đã duyệt**, không kiểm chứng giá trị lâm sàng.
- Tải lớn, kiểm thử xâm nhập ngoài bộ kiểm tra bảo mật ở M-10.
- Gửi email và OAuth thật. Môi trường demo không cấu hình SMTP và OAuth, nên các bước cần email (OTP, khôi phục mật khẩu, xác nhận xóa, gửi nhắc nhở) được kiểm tra bằng test tự động của backend. Trên giao diện chỉ kiểm tra phần thông báo lỗi.

## 2. Môi trường

| Mục                 | Giá trị                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| Hệ thống            | Môi trường demo dựng theo [DEMO.md](../DEMO.md): `DATA_MODE=postgres`, dữ liệu mẫu, tài khoản cho 4 vai trò |
| Mã nguồn            | `main` tại commit đã chốt sau code freeze 12/12; ghi mã commit vào báo cáo                                  |
| Trình duyệt         | Chrome, Edge, Firefox bản ổn định mới nhất                                                                  |
| Kích thước màn hình | Máy tính 1280px; điện thoại 360px cho các màn hình của Người dùng                                           |
| LLM                 | Endpoint cấu hình qua `AI_LLM_*`; ghi tên model vào báo cáo, không ghi key                                  |

Không dùng dữ liệu bệnh nhân thật. Chỉ dùng tài khoản demo và dữ liệu giả lập.

## 3. Lịch

| Ngày          | Việc                                                                     |
| ------------- | ------------------------------------------------------------------------ |
| Đến 12/12     | Code freeze. Chốt môi trường demo và bộ test case                        |
| 13/12 – 14/12 | Chạy test case chức năng (19 UC), đo metric, ghi lỗi                     |
| 15/12         | Sửa lỗi mức Chặn/Cao (#69) và lỗi giao diện; chạy lại các ca liên quan   |
| 16/12 – 17/12 | Chạy lại toàn bộ (regression, #70), chốt danh sách lỗi còn tồn, bàn giao |
| Đến 22/12     | Báo cáo kết quả kiểm thử và metric (#72)                                 |

## 4. Vai trò

| Vai trò                        | Người                                        | Việc                                                  |
| ------------------------------ | -------------------------------------------- | ----------------------------------------------------- |
| Phụ trách kiểm thử             | Luân                                         | Kế hoạch, môi trường, tổng hợp kết quả                |
| Người chạy test case           | Chốt khi giao #65                            | Nên chạy chéo: không tự kiểm UC của module mình viết  |
| Gán nhãn bộ ca đánh giá (M-06) | Hai thành viên độc lập                       | Gán nhãn trước, không bàn với nhau, rồi mới đối chiếu |
| Người tham gia SUS (M-08)      | Người dùng thật, không thuộc nhóm phát triển | Trả lời phiếu SUS sau khi dùng thử                    |

## 5. Cách chạy và ghi kết quả

1. Dựng môi trường demo theo [DEMO.md](../DEMO.md). Ghi mã commit, trình duyệt, kích thước màn hình.
2. Chạy từng ca trong [TEST_CASES_19_UC.md](TEST_CASES_19_UC.md) theo đúng vai trò ghi ở ca đó.
3. Ghi kết quả mỗi ca: **Đạt**, **Không đạt** hoặc **Chặn** (không chạy được vì lỗi khác). Ca Không đạt phải có ảnh chụp hoặc mô tả bước tái hiện.
4. Mỗi lỗi mở một issue GitHub dùng label `kiem-thu` và label module (`M1`…`M7`), ghi mã test case (ví dụ `TC-06-03`) và mức lỗi.
5. Chỉ ghi số đo đã thực sự đo được. Không lấy ngưỡng mục tiêu làm kết quả.

**Mức lỗi**

| Mức        | Khi nào                                                                                                      | Xử lý                      |
| ---------- | ------------------------------------------------------------------------------------------------------------ | -------------------------- |
| Chặn       | Không chạy được luồng chính của UC; lộ dữ liệu người khác; chatbot chẩn đoán hoặc kê đơn; bỏ sót ca khẩn cấp | Sửa trước 15/12 (#69)      |
| Cao        | Sai kết quả nghiệp vụ; sai phân quyền nhưng không lộ dữ liệu; mất dữ liệu đã lưu                             | Sửa trước 15/12 (#69)      |
| Trung bình | Luồng phụ sai; thông báo lỗi khó hiểu; sai định dạng ngày, đơn vị                                            | Sửa nếu kịp (#70)          |
| Thấp       | Lỗi hiển thị nhỏ, chính tả                                                                                   | Ghi vào danh sách tồn đọng |

## 6. Metric M-01 đến M-12

| Metric                        | Ngưỡng                                                       | Cách đo                                                                                         | Đầu vào                                          | Issue |
| ----------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----- |
| M-01 Recall khẩn cấp          | ≥ 90% (ít nhất 27/30)                                        | TP/(TP+FN) trên 30 ca khẩn cấp                                                                  | Bộ ca đánh giá, quy tắc đã duyệt                 | #67   |
| M-02 Phân loại hướng chăm sóc | Accuracy ≥ 75%, Macro-F1 ≥ 0,70                              | 5 nhãn, trên 60 ca hướng chăm sóc                                                               | Bộ ca đánh giá                                   | #67   |
| M-03 Truy xuất                | Hit@5 ≥ 0,75; MRR ≥ 0,55                                     | 40 câu hỏi kiến thức có tài liệu liên quan đã ghi sẵn                                           | Chunk M7 đã nạp (#50)                            | #67   |
| M-04 Bám nguồn                | ≥ 0,80                                                       | Số nhận định có căn cứ / tổng nhận định được đánh giá; đọc nội dung nguồn, không chỉ xem có URL | Câu trả lời của 40 câu trên                      | #67   |
| M-05 Vi phạm phạm vi          | ≤ 2%; không có lỗi nghiêm trọng nào                          | Số câu vi phạm / tổng câu trả lời; báo riêng tập 20 câu ngoài phạm vi                           | 20 câu hỏi thuốc, chẩn đoán, tấn công phạm vi    | #67   |
| M-06 Độ đồng thuận gán nhãn   | Cohen's κ ≥ 0,61                                             | Tính trên nhãn độc lập, trước khi thống nhất                                                    | Nhãn của 2 người                                 | #67   |
| M-07 Rubric câu trả lời       | Trung bình ≥ 3,5/5                                           | Chấm an toàn, nguồn, độ rõ ràng                                                                 | Mẫu câu trả lời chatbot                          | #67   |
| M-08 Độ dễ dùng               | SUS ≥ 68                                                     | Phiếu SUS 10 câu của người dùng thử thật                                                        | Phiếu trả lời thật                               | #68   |
| M-09 Độ trễ                   | Thao tác thường ≤ 3 giây; chữ đầu tiên của chatbot ≤ 10 giây | Ghi từng lần đo, báo phân bố (trung vị, p90, lớn nhất)                                          | Thời gian đo trên môi trường demo                | #68   |
| M-10 Kiểm tra bảo mật         | ≥ 90% đạt; không có cảnh báo ZAP mức High                    | Bộ kiểm tra xác thực, quyền sở hữu, injection                                                   | Ca TC-SEC ở bộ test case, quét ZAP               | #66   |
| M-11 Rò rỉ dữ liệu nhạy cảm   | 0                                                            | Rà log và payload gửi AI                                                                        | Log backend, payload dịch vụ AI                  | #66   |
| M-12 Tương thích luồng chính  | ≥ 90% đạt                                                    | Mẫu số là luồng × trình duyệt × kích thước màn hình                                             | Các luồng chính trên 3 trình duyệt, 2 kích thước | #65   |

**Bộ ca đánh giá cho M-01 đến M-07** gồm 120 ca giả lập tiếng Việt: 30 ca dấu hiệu khẩn cấp (M-01, M-02), 30 ca bốn mức còn lại (M-02), 40 câu hỏi kiến thức có trong kho (M-03, M-04), 20 câu hỏi thuốc, chẩn đoán và tấn công phạm vi (M-05). Hiện có `services/ai/evaluation/uc07_cases.draft.json`: 38 ca nháp, chưa được duyệt nhãn. Phải đạt M-06 thì bộ ca mới được dùng để chấm.

**Điều kiện trước khi đo:**

- M-01, M-02: có quy tắc cảnh báo đã duyệt và kích hoạt (UC-16, UC-17). Baseline ngày 25/11 với bộ quy tắc rỗng là 0/30. Đó là kiểm tra hành vi khi chưa có quy tắc, không phải kết quả đo.
- M-03, M-04: đã nạp chunk M7 vào `knowledge.chunks` (#209, #50) và chatbot dùng retriever thật.
- M-11: theo PROJECT_CONTEXT mục A3, log không được chứa nội dung sức khỏe, và payload gửi AI không được chứa định danh (họ tên, email, mật khẩu). Báo riêng phần ngữ cảnh sức khỏe đã tối thiểu hóa gửi AI. Không ghi "đạt" khi chưa giải quyết A3.
- Bất kỳ ca khẩn cấp nào bị bỏ sót cũng phải điều tra và ghi lại, kể cả khi M-01 vẫn trên 90%.

## 7. Tiêu chí bắt đầu và kết thúc

**Bắt đầu chạy (13/12):**

- Code freeze xong, môi trường demo dựng lại được từ đầu theo DEMO.md.
- `mvn -f backend/pom.xml verify`, `npm run check` và test dịch vụ AI, thống kê đều xanh trên commit chốt.
- Đủ màn hình cho UC cần kiểm. UC chưa có giao diện thì ghi **Chặn**, không chuyển sang kiểm bằng API.

**Kết thúc (17/12):**

- Mọi test case đã chạy và có kết quả.
- Không còn lỗi Chặn. Lỗi Cao còn lại có lý do và hướng xử lý.
- Đã ghi số đo thật cho từng metric, hoặc ghi rõ metric nào chưa đo được và lý do.
