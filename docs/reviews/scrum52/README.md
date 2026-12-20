# SCRUM-52 · Bàn giao kiểm duyệt Safety Gate

**Mới nhất trên demo ea68460, 18/12/2026.** Sau [lần trả lại bảy mục](demo-uc17-6aa20dc.md), nhóm sửa và gửi lại đúng bảy phiên bản qua tài khoản thử nghiệm. [Biên bản sau duyệt](demo-uc17-ea68460.md) ghi nhận 38/38 bật trên demo, 0 chờ, 38 lượt API và bảy ca Edge.

**Rà lại ngày 18/12, mã ứng dụng `eb78d58`.** Xem [kết quả kiểm tra #58, #63 và #268](review-2026-12-18.md), [38 mục kèm nguồn](uc17-rules-2026-12-18.csv) và [7 câu hỏi mẫu](agent-samples-2026-12-18.json). Các lần chạy tạm không ghi quyết định lên demo.

**Bối cảnh trước duyệt.** Đợt ngày 17/12/2026 có 38 đề xuất. [Kết quả kiểm thử chat](chat-safety-2026-12-17/README.md) dùng dữ liệu tổng hợp. Trước khi gửi lại các mục cần sửa, kiểm tra phiên bản mới và hàng đợi trên môi trường cần duyệt.

## Hai việc cần tách riêng

[Báo cáo M1 và M4 ngày 17/12](m1-m4-2026-12-17.md) ghi kết quả gửi duyệt, xử lý phiên bản cũ, phản hồi ẩn danh và quyền xem lịch sử trên môi trường tạm.

1. **Review mã trên GitHub.** Kiểm tra [#272](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/272) trước, rồi [#273](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/273). Mỗi PR cần người duyệt mã độc lập và CI đạt trên bản mới nhất. Sau khi merge #272, kiểm tra lại #273 có cần đồng bộ với `main` trước khi duyệt. Đây là bước của nhóm phát triển.
2. **Giang rà nội dung tại UC-17.** Luân xác nhận môi trường `se214demo`, commit thực tế của backend và AI, từ điển, danh mục và migration V027 trước khi Giang ghi quyết định. Có thể đọc nguồn trước. Không dùng UUID hoặc phiên bản của lần [chạy local ngày 12/12](rules-01-12-review-2026-12-12.md) để thao tác trên demo.

## Giang kiểm tra từng mục như thế nào

Mở hàng đợi UC-17, lọc `RULE`, xem đủ các trang và mở lại chi tiết từng mục. Đối chiếu **12 mục đã cập nhật và 26 mục bổ sung** với [danh mục](../../safety/quy_tac_canh_bao.json) và [phạm vi dự kiến](../../safety/quy_tac_canh_bao.md). Nếu thiếu, trùng hoặc khác nội dung, ghi rõ chênh lệch để Quỳnh đối chiếu. Số thứ tự chỉ giúp tìm mục.

- Kiểm tra tên, điều kiện `all` và `any`, trường phải hỏi, mức chăm sóc, chuyên khoa, tên nguồn và URL. Mở nguồn gốc, ghi đoạn hoặc mục làm căn cứ, phạm vi áp dụng và ngoại lệ. Kiểm tra cả cách chuyển câu tiếng Việt thành mã.
- Thử câu đúng phạm vi, câu gần giống nhưng không đủ điều kiện và trường hợp thiếu thông tin. Dùng câu tổng hợp. Ghi kỳ vọng trước khi xem kết quả, mã thực tế và ID khớp. Khi các mục còn chờ duyệt, dùng bản sao thử tách biệt như trong báo cáo chat.

| Mục   | Cần đối chiếu kỹ                                                                                                                                                      |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01–12 | Rà lại [90 ca cũ](rules-01-12-review-2026-12-12.json), gồm phủ định, tiền sử, câu hỏi kiến thức, thời điểm, vị trí và biên thời lượng.                                |
| 13–30 | Xét riêng từng tổ hợp dấu hiệu. Với 14–16, phân biệt “đã hết”, “nói nhầm”, giả định và triệu chứng còn tiếp diễn. Kiểm tra cả mốc thời gian mà nguồn đề cập.          |
| 31–32 | Rà tuổi, thời lượng và ngoại lệ của mục 31. Mã `persistent_fever` hiện chưa biểu diễn đủ các thông tin đó. Với 32, kiểm tra điều kiện và phạm vi nguồn về vết thương. |
| 33–36 | Kiểm tra thiếu xác nhận, xác nhận đúng ở lượt kế, chuyển phiên và xuất hiện dấu hiệu mới.                                                                             |
| 37–38 | Đối chiếu trường cần hỏi với dữ kiện còn thiếu, gồm vị trí đau, mức độ và thời điểm.                                                                                  |

**Chỉ ghi quyết định sau khi đã rà đúng phiên bản.** [UC-17](../../UC17_REVIEW_CONTRACT.md) ghi một sự kiện cho mỗi quyết định. [Mã M1](../../../backend/src/main/safety/RuleRepository.java) bật quy tắc và ghi thời điểm xác minh nguồn ngay khi chọn `APPROVED`. Chọn `RETURNED` khi cần sửa và ghi lý do, ca tái hiện, kỳ vọng và điều cần thay đổi. Nếu chưa đủ căn cứ, giữ mục chờ duyệt và ghi điểm còn thiếu. Nếu version thay đổi hoặc mục đã được xử lý, đọc lại trước khi tiếp tục.

## Nộp kết quả để lần sau đọc được ngay

1. Sao chép [mẫu CSV 38 dòng](uc17-rules-template.csv) thành `uc17-rules-YYYY-MM-DD.csv` trong thư mục này. Giữ nguyên mẫu, dùng UTF-8. Các giá trị trong một danh sách cách nhau bằng `|`. Không dùng CSV để nhập quyết định vào hệ thống.
2. Điền `environment` và `deployedCommit`. Lấy `subjectId`, `subjectVersion`, `decision`, `note`, `eventId` và `createdAt` từ sự kiện UC-17, trong đó `eventId` là `event.id`. Ghi đường dẫn bằng chứng vào `evidence`. Mục chưa quyết định để trống trường sự kiện, ghi vướng mắc ở bằng chứng. Không lưu thông tin đăng nhập hoặc bệnh án.
3. Thêm một dòng vào bảng dưới, dẫn đến CSV và bằng chứng. Ghi tổng số đã duyệt, trả lại, còn chờ và người xử lý các mục trả lại. Nếu backend và AI khác commit, ghi rõ cả hai. Dẫn lại dòng bàn giao trong [#63](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/63).
4. Sau quyết định, nhóm kiểm tra lại tập quy tắc thực sự được nạp và chạy lại chat/SSE trên môi trường đó. Đánh giá M-01/M-02 bằng nhãn độc lập. 38 câu nháp đã dùng khi soạn quy tắc chỉ phục vụ kiểm thử hồi quy.

| Ngày       | Môi trường và phiên bản           | Kết quả và bằng chứng                                                                                                | Việc tiếp theo                                          |
| ---------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 17/12/2026 | PostgreSQL tạm, bản tích hợp #273 | [Kiểm thử Java → AI → SSE](chat-safety-2026-12-17/README.md). Chưa ghi quyết định UC-17 trên demo trong lần thử này. | Xác nhận phiên bản triển khai trước khi duyệt nội dung. |
| 18/12/2026 | PostgreSQL tạm V027, Java và AI tại `440bd68` | [19 ca đính chính qua HTTP/SSE](corrections-sse-2026-12-18.csv). Không có quyết định UC-17 trong lần chạy này. | Rà độc lập trên phiên bản demo đã xác minh. |
| 18/12/2026 | Demo V027 chỉ đọc, kiểm thử riêng tại `eb78d58` | [38 chờ, 0 bật, 0 trả lại trong đợt này](uc17-rules-2026-12-18.csv). [34 ca đính chính](corrections-sse-34-2026-12-18.csv). | Rà các giới hạn của nguồn và xác minh lại bản triển khai. |
| 18/12/2026 | se214demo V027, backend và AI `6aa20dc` | [31 bật, 7 trả lại, 0 chờ](uc17-decisions-6aa20dc.csv). [38 lượt API sau duyệt](uc17-after-6aa20dc.csv). | M1 rà nguồn và phạm vi, M4 rà trích xuất. Thử lại 02, 26, 27, 31, 32, 37, 38. |
| 18/12/2026 | se214demo V027, backend và AI `ea68460` | [38 đang bật, 0 chờ](uc17-decisions-ea68460.csv). [38 lượt kiểm tra](uc17-after-ea68460.csv). | Đánh giá bằng bộ nhãn độc lập trước khi kết luận M-01/M-02. |

### Kiểm thử hồi quy ngày 18/12

Cột `case` trong CSV đánh số từ 1 theo thứ tự của [19 tình huống tổng hợp](../../../tests/fixtures/chat-corrections.json). Java kiểm tra cả cách tách thành nhiều lượt và gộp vào một tin. [Kịch bản HTTP/SSE](../../../tests/browser/chat/safety_e2e.py) gửi bản gộp qua API chat, đối chiếu các mã Java gửi sang AI với Python và với kỳ vọng. Cả 19 ca đều khớp. Ca 1 rút lại dấu hiệu ngay trong tin nhắn. Ca 2 phủ định hai dấu hiệu liên tiếp. Ca 11 đặt câu hỏi giả định nên hai dấu hiệu đã khai vẫn được giữ.

Cùng lần chạy trên Edge, 90 câu cũ được thử khi các quy tắc còn chờ duyệt và khi có bản sao thử được bật. Cả 180 lượt đều khớp kỳ vọng. Thêm 38 ca nháp và 19 ca mới, tổng cộng có 237 lượt HTTP/SSE. Kịch bản giao diện chạy 32 lượt. Mô hình sinh văn bản được tắt hoặc mô phỏng. Cả 38 bản gốc trên cụm tạm vẫn chờ duyệt. Kết quả này chỉ dùng để kiểm tra tích hợp, chưa xác nhận nội dung hoặc trạng thái duyệt trên demo.
