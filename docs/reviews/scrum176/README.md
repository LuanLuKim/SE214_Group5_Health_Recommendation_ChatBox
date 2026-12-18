# Khảo sát trải nghiệm sau bốn nhiệm vụ

Bản 1.0 ngày 18/12/2026 · [SCRUM-176](https://kimluanlu95.atlassian.net/browse/SCRUM-176) · [#238](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/238) · [Kịch bản #243](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/243) · [Công cụ #244](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/244)

SUS (System Usability Scale) đo cảm nhận về độ dễ dùng của toàn ứng dụng. Mỗi người ngoài nhóm thử bốn nhiệm vụ rồi điền **một phiếu gồm 10 câu**. Năm người tạo ra 5 phiếu và 20 dòng quan sát. Bộ này chưa chứa phản hồi thật.

## Chuẩn bị trước buổi thử

1. Tải [phiếu ngoại tuyến](Phieu-SUS.html) và [bảng Excel trống](SUS-M08.xlsx) bằng nút tải tệp gốc của GitHub. Mở HTML trên máy điều phối bằng Edge. Mở Excel riêng, tránh để người thử nhìn thấy công thức hoặc câu trả lời của người khác.
2. Chạy thử nội bộ với mã P00 trong biên bản riêng. Dùng một bản sao của bộ công cụ và một mã thử trong danh sách để kiểm tra bước nộp. Xóa bản thử trước P01. Ghi thời lượng thực tế, vướng mắc, điều chỉnh và bản chốt ở [#243](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/243). [Kiểm tra kỹ thuật](demo-6aa20dc.md) chưa thay thế lượt chạy này.
3. Dùng cùng bản ứng dụng, thiết bị và hướng dẫn cho P01–P05. Ghi ngày, phiên bản, trình duyệt, thiết bị và tình trạng kênh nhắc ở trang **Buổi thử**. Mỗi lượt dùng hồ sơ giả mới, chưa áp dụng lộ trình, có mẫu ngủ và hoạt động hôm nay. Chỉ dùng hộp thư thử nghiệm cục bộ. Kiểm tra múi giờ và ngày trên máy.
4. Chuẩn bị phiên quản trị demo riêng chỉ có số liệu giả. Mở sẵn trang thống kê, kiểm tra bộ lọc và tổng bảy ngày tính cả hôm nay. Nếu không bảo đảm cách ly dữ liệu, dừng UC-19 và ghi sự cố. Không giao mật khẩu hoặc để người thử truy cập dữ liệu ngoài phạm vi.

## Kịch bản 15–20 phút

**Mở đầu, 2 phút.** “Cảm ơn bạn đã dành thời gian. Nhóm đang đánh giá ứng dụng. Bạn chỉ dùng dữ liệu giả và có thể dừng bất cứ lúc nào. Tôi sẽ ghi lại các bước gây khó khăn và câu trả lời theo mã, không ghi tên. Bạn có đồng ý tham gia không?” Chỉ tiếp tục khi người thử đồng ý.

**Thao tác, 10–12 phút.** Đọc từng yêu cầu ở cột giữa. Không chỉ vị trí nút. Khi người thử hỏi hoặc không tiến triển sau 60 giây, hỏi “Bạn mong tìm thấy chức năng này ở đâu?” rồi dùng tối đa một gợi ý ở cột cuối. Sau 90 giây nữa nếu vẫn bế tắc, ghi lại và chuyển bước. Nếu phải chuẩn bị trạng thái để làm bước sau, ghi riêng thao tác của điều phối viên.

| Nhiệm vụ | Lời đọc | Điều quan sát và gợi ý khi cần |
| --- | --- | --- |
| UC-12 | “Bạn muốn ngủ đều hơn. Hãy chọn một lộ trình có sẵn, xem lịch, áp dụng rồi tìm lại lộ trình đang dùng.” | Kiểm tra đúng mục tiêu và lịch sau khi mở lại. Gợi ý “Hãy tìm danh sách lộ trình.” |
| UC-13 | “Bạn vừa hoàn thành một hoạt động hôm nay. Hãy ghi nhận, xem tiến độ rồi hoàn tác vì bạn đã ghi nhầm.” | Tiến độ thay đổi và trở về ban đầu. Gợi ý “Hãy xem hoạt động của hôm nay.” |
| UC-14 | “Hãy tạo lời nhắc lúc 19 giờ thứ Hai và thứ Tư, đổi sang 19 giờ 15 rồi tắt nhắc.” | Kiểm tra cả hai ngày, giờ mới và trạng thái tắt sau khi tải lại. Gợi ý “Hãy xem phần quản lý nhắc.” Ghi đúng thông báo nếu kênh gửi bị chặn. |
| UC-19 | Sau khi chuyển sang phiên quản trị demo, đọc “Có bao nhiêu lượt tương tác chatbot trong bảy ngày gần nhất? Bạn có thể kiểm tra con số đó ở đâu?” | Đối chiếu với tổng các dòng cùng kỳ tại thời điểm thử. Gợi ý “Hãy kiểm tra khoảng ngày.” Đóng phiên quản trị ngay sau bước này. |

Ở trang **Quan sát**, ghi một dòng cho mỗi mã và UC. Chọn **Tự làm** nếu đạt độc lập, **Cần gợi ý** nếu đạt sau trợ giúp, **Chưa hoàn thành** nếu chưa đạt. Ghi gợi ý thực tế, điểm vướng, lỗi demo và số giây. Phân biệt lỗi ứng dụng với khó khăn thao tác. Đối chiếu [ca kiểm thử](../../testing/TEST_CASES_19_UC.md).

**Phiếu và kết thúc, 3–6 phút.** “Hãy đánh giá trải nghiệm chung vừa rồi. Chọn mức 1 đến 5 cho từng nhận định theo ấn tượng đầu tiên.” Để người thử tự điền. Sau khi lưu, hỏi “Bước nào khiến bạn phân vân nhất?” và “Bạn muốn đổi điều gì ở bước đó?” Ghi ý kiến vào **Buổi thử**. “Cảm ơn bạn. Phần thử đã kết thúc.”

Kiểm tra mã và tệp đã tải, chuyển CSV vào thư mục riêng có giới hạn quyền, mở phiếu mới và đóng phiên cũ. Chỉ dọn dữ liệu thử của lượt vừa xong. Kiểm tra lại điều kiện ban đầu trước lượt tiếp theo.

## Chuyển câu trả lời và tính điểm

- Với HTML, mở CSV bằng Excel, chọn UTF-8 và dấu phẩy. Sao chép **dòng dữ liệu** gồm mã và Q1–Q10. Với Google Forms, bỏ cột thời gian và hàng tiêu đề. Mỗi mã chỉ có một dòng. Không ghép hai nguồn cho cùng người.
- Dán **giá trị** vào đúng dòng của vùng B9:L13 trên trang **Điểm SUS**. Giữ nguyên công thức bên phải. Xem nguyên văn tại **Câu hỏi**. Nếu thiếu, sai mã hoặc trùng, kiểm tra tệp gốc và xin phản hồi thật khi cần. Không tự điền.
- Câu lẻ đóng góp mức chọn trừ 1. Câu chẵn đóng góp 5 trừ mức chọn. Cộng 10 phần rồi nhân 2,5 để ra điểm 0–100. Chỉ so trung bình chưa làm tròn của 5 phiếu hợp lệ với ngưỡng 68. Đây là điểm trên thang SUS. Không diễn giải thành tỷ lệ người hài lòng.
- Excel đã tính đúng 100, 50 và 0 với ba mẫu cực thuận, trung lập và cực nghịch. Kết quả thử trung bình 67,5 chưa đạt, 68 đạt. Thiếu câu, mã trùng, điểm 6 hoặc số thập phân đều không đủ điều kiện kết luận. Edge ở bề rộng 360 và 1280 px đã kiểm tra bắt buộc trả lời, thứ tự CSV và mở phiếu mới.
- Chỉ chia sẻ bảng ẩn danh đã kiểm tra với người phụ trách và Luân qua quyền xem phù hợp. Ghi số phiếu, điểm trung bình, kết luận và khó khăn theo UC tại #238, #68 và #71. Không đẩy CSV, bảng đã điền, tài khoản hoặc thông tin sức khỏe lên GitHub.

## Tùy chọn Google Forms

[TaoPhieu.gs](TaoPhieu.gs) chứa hàm tạo nháp. Chưa có đường dẫn trả lời trực tuyến. Để dùng Google Forms, người quản lý biểu mẫu tạo dự án riêng trong [Apps Script](https://script.google.com/), dán mã và chạy `taoPhieuSUS`. Mở URL chỉnh sửa từ nhật ký trong tài khoản quản lý. Kiểm tra mã bắt buộc, 10 thang 1–5, đúng thứ tự, không thu email, không chia sẻ kết quả. Thử bằng bản sao. Khi sẵn sàng, giới hạn người trả lời, xuất bản và kiểm tra từ phiên người tham gia. Chỉ cung cấp liên kết trả lời, giữ kín URL chỉnh sửa. Xem [hướng dẫn FormApp](https://developers.google.com/apps-script/reference/forms/form-app).
