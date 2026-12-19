# Nhập điểm SUS từ Google Forms

Dùng [bảng Excel trống](SUS-M08.xlsx) cho [#244](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/244). Tạo bản sao riêng trước khi nhập phản hồi.

1. Tạo Google Form gồm mã P01 đến P05 và 10 câu bắt buộc theo đúng thứ tự ở trang **Câu hỏi**. Giữ nguyên chiều câu và thang từ 1 (hoàn toàn không đồng ý) đến 5 (hoàn toàn đồng ý). Tắt thu email, không hỏi tên hay dữ liệu sức khỏe. Bản dịch của nhóm chưa được kiểm định riêng.
2. Mỗi mã ứng với một người, một phiếu sau ba nhiệm vụ. Ghi điều kiện ở **Buổi thử** và ba dòng cho mỗi mã ở **Quan sát**. Nếu dữ liệu từ Form có cột thời gian, bỏ cột này khi sao chép.
3. Dán giá trị mã và Q1 đến Q10 vào B9:L13 của **Điểm SUS**. Nếu giữ sẵn mã, dán riêng 10 câu vào C:L đúng dòng. Không ghi đè công thức ở M:N. Kiểm tra cảnh báo, đối chiếu phiếu gốc nếu sai. Không tự điền ô thiếu.
4. Câu lẻ lấy điểm trừ 1. Câu chẵn lấy 5 trừ điểm. Tổng nhân 2,5. B5 đếm phiếu hợp lệ, F5 là trung bình, M5 là kết luận. Chỉ so với ngưỡng 68 khi đủ 5 phiếu hợp lệ. Điểm SUS không phải phần trăm.

## Kiểm tra công thức ngày 19/12/2026

| Dữ liệu thử trong Excel | Mong đợi | Thực tế |
|---|---|---|
| Câu lẻ 5, chẵn 1 / toàn 3 / lẻ 1, chẵn 5 | 100 / 50 / 0 | Đạt cả ba |
| Trung bình 67,5 rồi 68 | Chưa đạt rồi đạt | Đạt cả hai |
| Trùng mã, sai mã, thiếu câu, nhập 6 hoặc 2,5 | Báo lỗi và loại phiếu sai | Đạt |

Tệp bàn giao không lưu mẫu thử. Chưa đo M-08. Khi có dữ liệu thật, chỉ chia sẻ bản tổng hợp ẩn danh ở #238 và chuyển kết quả cho #71. Giữ riêng tệp đã nhập và dữ liệu gốc.
