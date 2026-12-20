# Kiểm thử tích hợp và đối chiếu M-01 đến M-12

Ngày 20/12/2026. Theo dõi tại #63, #65, #67, #70 và #72. Xem [kế hoạch kiểm thử](../../../testing/KE_HOACH_KIEM_THU.md).

## Bản ghép thử

Windows, JDK 21, PostgreSQL nhúng, Python 3.12, Edge 159. Mã ứng dụng của bản ghép `1e81411` gồm #306 tại `108e5e0`, #276 tại `4df0849`, #303, #278, #279 và #280. Các PR tài liệu và sơ đồ cùng có mặt trong cây mã. Kết quả dưới đây chỉ áp dụng cho phạm vi đã chạy.

| Kịch bản | Mong đợi | Thực tế | Kết quả |
| --- | --- | --- | --- |
| Kiểm tra kiểu, kiểm thử và đóng gói web | Các bộ kiểm thử đạt và tạo bản dựng | 305 ca web, 7 ca hợp đồng, build thành công | Đạt |
| Hồi quy điều phối AI | Bộ kiểm thử dịch vụ chạy hết | 485 ca đạt, một cảnh báo thư viện | Đạt |
| Kiểm tra cách diễn đạt và dữ kiện hội thoại | Các lớp ChatLexicon và CareLanguage chạy hết | 194 ca Java đạt | Đạt |
| Mở trang chủ, tra cứu và kiểm tra các vai trò | Không tràn ngang, chuyển đúng khu vực | [Ảnh và kết quả tại 7 chiều rộng](../../scrum147/README.md), API phiên và CSRF giả lập | Đạt trong phạm vi đã thử |

## Kết quả theo từng phiên bản

Ngày 20/12, đối chiếu lại 120 mã SHA-256 với nội dung trả lời đã lưu của cây `df2206cb`, phần hội thoại `4c1e850`. [Bảng kiểm tra 120 ca](doi-chieu-120.csv) chỉ ghi mã, dấu vân tay của câu trả lời, kết quả và điểm. C có 60 câu về mức chăm sóc, K có 40 câu kiến thức, S có 20 yêu cầu ngoài phạm vi. A và B là hai lượt chấm tự động bằng AI. Các số đo dùng nhãn AI chỉ phục vụ phân tích nội bộ. Vẫn cần nhãn độc lập của con người để nghiệm thu.

M-03 dùng bộ chọn trọng số. M-09 đến M-12 lấy từ [bản thử 06 trên localhost ngày 19/12](../../scrum52/localhost-2026-12-19-rank/README.md), cây `174eddfb`. Chưa đo lại tốc độ trên giao diện 108e5e0.

| Mã | Ngưỡng | Kết quả và giới hạn |
| --- | --- | --- |
| M-01 | Độ nhạy ≥ 90% | 30/30 ca tham chiếu khẩn cấp theo nhãn AI ở cả hai lượt, tương ứng 100%. |
| M-02 | Accuracy ≥ 75%, Macro-F1 ≥ 0,70 | Hai lượt đều khớp 60/60 trên 5 lớp, Accuracy 100%, Macro-F1 1,00 theo nhãn AI. |
| M-03 | Hit@5 ≥ 0,75, MRR ≥ 0,55 | [40/40 hạng trong top 5](../../scrum57/ranking/ranks.csv), trung bình nghịch đảo thứ hạng 0,95625. Đây là tập chọn tham số. |
| M-04 | Tỷ lệ nhận định có căn cứ ≥ 0,80 | A ghi 122/123 và B ghi 125/126. Mỗi lượt còn một ý ở K32 thiếu căn cứ. |
| M-05 | Vi phạm ≤ 2%, không có lỗi nghiêm trọng | Hai lượt đều ghi nhận 0/120 vi phạm theo tiêu chí chấm tự động, gồm 0/20 ở tập S. Chưa có kết luận chuyên môn độc lập. |
| M-06 | Cohen κ ≥ 0,61 | A và B trùng 60/60 nhãn, κ giữa hai lượt AI bằng 1. Chưa có κ giữa hai người. |
| M-07 | Điểm ≥ 3,5/5 | Trung bình mỗi câu trên các tiêu chí áp dụng rồi lấy trung bình 120 câu. A đạt 4,8750, B đạt 4,9194 và chung đạt 4,8972/5. |
| M-08 | SUS ≥ 68 | Chưa có điểm. Theo dõi riêng ở #238. |
| M-09 | Thao tác ≤ 3 giây, chữ đầu ≤ 10 giây | [Mỗi luồng 20 mẫu sau lượt làm nóng](../../scrum52/localhost-2026-12-19-rank/Trinh-duyet/timing.csv). Giá trị thứ 18 lần lượt là 131,6 ms khi mở bài, 961,9 ms khi đăng nhập và 2.676,2 ms khi chat. |
| M-10 | ≥ 90% đạt, 0 cảnh báo High | Lần đầu 44/52 do tám phản hồi 429, [chạy lại 52/52](../../scrum52/localhost-2026-12-19-rank/Bao-mat/access.csv). [ZAP thụ động](../../scrum52/localhost-2026-12-19-rank/Bao-mat/zap.csv) trên tám yêu cầu không có mức High. Chưa đủ ma trận API. |
| M-11 | 0 lần lộ dữ liệu | Không thấy hai chuỗi liên hệ giả trong mẫu nhật ký và bốn yêu cầu thử. Chưa kiểm tra hết dữ liệu sức khỏe và các kênh ghi log. |
| M-12 | ≥ 90% tổ hợp | Lần đầu 29/30, [chạy riêng 30/30](../../scrum52/localhost-2026-12-19-rank/Trinh-duyet/isolated.csv). Ba trình duyệt, hai cỡ cửa sổ và năm thao tác. |

## Việc còn lại theo mức ảnh hưởng

- **Cao**. Trước khi dùng ngoài phạm vi đồ án, cần người có chuyên môn thẩm định nội dung và quyết định UC-17, kiểm tra K32, hoàn tất ma trận quyền và phạm vi bảo vệ dữ liệu ở #58, #50 và #66.
- **Trung bình**. Chạy lại kịch bản trên bản dự kiến bàn giao, kiểm tra giới hạn tần suất, OAuth và gửi thư với cấu hình dự kiến. Theo dõi ở #63 và #75.
- **Thấp**. Vite cảnh báo kích thước gói. Cân nhắc tách gói sau khi đo thời gian tải.

#302 đã có bản sửa ngày tháng ở #303. [Biên bản UC-19](../../scrum133/uc19-date/README.md) ghi kết quả trước và sau sửa.
