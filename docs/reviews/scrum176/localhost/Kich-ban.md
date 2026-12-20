# Thử ba chức năng lối sống trên localhost

[#243](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/243) thuộc SCRUM-176. Dùng cùng một bản demo cho cả buổi. Bản tham chiếu là 6aa20dc. Ghi đúng mã commit thực tế, thiết bị, trình duyệt và tình trạng gửi nhắc trên trang Buổi thử.

## Trước mỗi lượt

Mở phiên riêng với tài khoản thử mới, đã đồng ý điều khoản. Dùng hồ sơ giả có mục tiêu ngủ đều, chưa áp dụng lộ trình. Kiểm tra có mẫu phù hợp và có hoạt động hôm nay. Đóng phiên và đổi tài khoản sau mỗi lượt. Không cấp quyền quản trị.

“Bạn có muốn thử ứng dụng trong khoảng 15 phút không? Bạn có thể dừng bất cứ lúc nào. Nhóm chỉ ghi lại thao tác và ý kiến theo mã. Bạn hãy dùng dữ liệu giả và tự thao tác trên máy này.”

Chỉ bắt đầu khi người thử đồng ý. Đọc từng yêu cầu, để người thử tự tìm nút. Nếu họ cần hỗ trợ, ghi lại gợi ý và bước gặp khó khăn.

| Việc | Lời đọc | Cách kiểm tra |
|---|---|---|
| UC-12 | Bạn muốn ngủ đều hơn. Hãy chọn một lộ trình mẫu, áp dụng rồi tìm lại lộ trình đó. | Khi mở lại vẫn thấy đúng lộ trình và lịch. |
| UC-13 | Hãy đánh dấu một hoạt động hôm nay, xem tiến độ rồi bỏ đánh dấu vì vừa ghi nhầm. | Tiến độ tăng rồi trở về ban đầu. |
| UC-14 | Hãy đặt nhắc lúc 19 giờ thứ Hai và thứ Tư, đổi thành 19 giờ 15 rồi tắt. | Sau khi tải lại, lịch giữ đúng hai ngày, giờ mới và trạng thái tắt. Ghi riêng nếu chưa kiểm tra gửi thư. |

Ghi thời gian, kết quả, sự cố và gợi ý cho từng việc ở trang Quan sát. Nếu một bước thất bại, ghi nhận trước khi hỗ trợ chuyển bước.

## Sau khi thao tác

Mời người thử tự trả lời 10 câu SUS một lần trước khi thảo luận. Sau đó hỏi “Bước nào khiến bạn phân vân nhất?” và “Bạn muốn sửa gì ở bước đó?”. Ghi ý kiến theo mã. UC-19 dành riêng cho quản trị viên và không tính vào SUS.

Đây là kịch bản chuẩn bị. Chưa có điểm M-08.

## Chạy thử kỹ thuật ngày 19/12/2026

Edge 159, 1366 × 768, tài khoản thử mới, OTP nhận qua Mailpit, API và PostgreSQL thật trên localhost. Bản ghép từ #276, #278, #279, #280 và #294 dùng V028. Gửi thư nhắc theo lịch đang tắt.

| Việc | Kết quả mong đợi | Kết quả thực tế | Trạng thái |
|---|---|---|---|
| UC-12 | Lộ trình ngủ còn sau tải lại | Chọn mẫu, áp dụng, bấm Xong và mở Hôm nay. Hoạt động vẫn hiện sau tải lại. | Đạt |
| UC-13 | Tiến độ thay đổi và có thể hoàn tác | Đánh dấu hoạt động đầu, chờ API lưu rồi bỏ đánh dấu. Tiến độ đọc lại từ API trở về giá trị cũ. | Đạt |
| UC-14 | Lưu thứ Hai và thứ Tư lúc 19 giờ, sửa thành 19 giờ 15 và giữ trạng thái tắt | Sau tải lại giao diện hiển thị T2, T4, 19 giờ 15 và Đã tắt. | Đạt phần lưu lịch |

Đây là lượt tự động kiểm tra kịch bản trước buổi thử. Chưa có phiếu của người dùng ngoài nhóm.
