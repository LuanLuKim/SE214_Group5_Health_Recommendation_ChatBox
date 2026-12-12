# Phân tích đề tài Trợ lý Sức khỏe AI

Trợ lý Sức khỏe AI là ứng dụng web tiếng Việt dành cho người từ 18 tuổi. Nhóm xây dựng bản mẫu để hỗ trợ tra cứu thông tin sức khỏe, định hướng bước chăm sóc tiếp theo và theo dõi thói quen sinh hoạt. Phạm vi loại trừ chẩn đoán, kê đơn, tra cứu thuốc và đặt lịch khám. [Đặc tả dự án](../../docs/requirements/PROJECT_CONTEXT.md)

## 1. Thị trường

Theo DataReportal, tỷ lệ sử dụng Internet tại Việt Nam vào cuối năm 2025 là **84,2% dân số**. Chỉ số này mô tả khả năng tiếp cận qua kênh trực tuyến. Quy mô nhóm sẽ dùng trợ lý sức khỏe và khả năng chi trả vẫn cần khảo sát riêng. [DataReportal, *Digital 2026: Vietnam*](https://datareportal.com/reports/digital-2026-vietnam)

| Sản phẩm | Tính năng được công bố |
| --- | --- |
| YouMed | Đặt khám với bác sĩ và cơ sở y tế, tư vấn trực tuyến và trợ lý y khoa AI. [YouMed](https://youmed.vn/dat-kham) |
| Hello Bacsi | Thư viện bài viết có kiểm duyệt y khoa, chatbot tiếng Việt, theo dõi sức khỏe và đặt khám. [Hello Bacsi](https://hellobacsi.com/tai-app/) |
| Ada Health | Hỏi thêm về triệu chứng, gợi ý các nguyên nhân có thể và cung cấp thông tin về bước tiếp theo. [Trung tâm trợ giúp Ada](https://ada.com/help/what-degree-of-liability-does-ada-accept/) |

Nhóm định vị sản phẩm ở bước trước khi người dùng liên hệ cơ sở y tế. Tài và Giang đồng ý ưu tiên cảnh báo trước khi sinh câu trả lời và dẫn nguồn cho thông tin sức khỏe. Trong lần thử Ada, Tài ghi nhận ứng dụng cho tra cứu triệu chứng và chưa thấy nguồn dẫn ở các câu đã thử. [Góp ý M5 và M2](https://kimluanlu95.atlassian.net/browse/SCRUM-62)

Ngày 11/12, khi tra cứu trên website công khai Hello Bacsi, từ trang chủ có thể mở bài về máy tạo ẩm và xem tên tác giả, bác sĩ tham vấn, lịch sử phiên bản, danh sách tài liệu tham khảo cùng ngày truy cập. Người đọc có thể lần từ bài viết đến nguồn như EPA hoặc Mayo Clinic. Điểm đối chiếu cho UC-10 là khả năng nhận biết nguồn và thời điểm xác minh ngay khi đọc bài. Phép thử chatbot Hello Bacsi với ba câu mẫu giao cho Giang vẫn chờ biên bản riêng. [Trang chủ Hello Bacsi](https://hellobacsi.com/) · [Bài viết đã kiểm tra](https://hellobacsi.com/ho-va-benh-duong-ho-hap/cac-van-de-ho-hap-khac/may-phun-suong-tao-am/)

## 2. Người dùng mục tiêu

Đối tượng chính là người từ 18 tuổi sử dụng tiếng Việt, có nhu cầu tự tìm hiểu một vấn đề sức khỏe hoặc theo dõi sinh hoạt. Hai tình huống giả định trong phạm vi đề tài là người chưa biết nên theo dõi hay đi khám và người muốn theo dõi cân nặng, giấc ngủ hoặc duy trì một thói quen. Khách có thể tra cứu thông tin công khai. Hỏi đáp và theo dõi cá nhân cần tài khoản và sự đồng ý xử lý dữ liệu theo đặc tả. Chuyên gia nội dung duyệt tài liệu và quy tắc cảnh báo. Quản trị viên quản lý tài khoản, phân quyền và xem thống kê tổng hợp. [Đặc tả dự án](../../docs/requirements/PROJECT_CONTEXT.md)

Hai tình huống trên còn là giả thuyết về nhu cầu. Khảo sát thăm dò 5 người trong đề cương thu ý kiến về nhu cầu sử dụng. Phép đo SUS do Dũng phụ trách thu 10 câu trả lời sau khi 5 người ngoài nhóm thử UC-12, 13, 14 và 19. Khi nhận dữ liệu, báo cáo sẽ nêu riêng kết quả của từng bộ câu hỏi. [SCRUM-62](https://kimluanlu95.atlassian.net/browse/SCRUM-62) · [Khảo sát SUS #238](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/238)

## 3. Nhu cầu cần giải quyết

Trong khảo sát trực tuyến năm 2025 về nhu cầu tra cứu trên Báo Sức khỏe & Đời sống, hơn **70%** trong **385 người được chọn thuận tiện** cho biết họ tìm thông tin sức khỏe ít nhất mỗi tháng một lần. Người trả lời cũng ưu tiên thông tin từ chuyên gia hoặc nghiên cứu khoa học và cách trình bày dễ hiểu. Nghiên cứu trực tuyến khác trên người trưởng thành Việt Nam ghi nhận chênh lệch về khả năng hiểu và sử dụng thông tin sức khỏe giữa các nhóm dân cư. [Tạp chí Y học Cộng đồng](https://tapchiyhcd.vn/index.php/yhcd/en/article/view/2717) · [Nguyen và cộng sự, *Patient Education and Counseling*](https://pubmed.ncbi.nlm.nih.gov/41830724/)

Từ các kết quả trên, nhóm ưu tiên câu trả lời ngắn, có nguồn để đối chiếu. Khi người dùng mô tả một vấn đề sức khỏe, hệ thống cần giải thích bước chăm sóc tiếp theo hoặc yêu cầu thêm thông tin. Với nhu cầu dài hạn, hệ thống cho phép ghi nhật ký chỉ số và đặt nhắc nhở theo mẫu đã duyệt. Mức độ hữu ích của từng chức năng vẫn cần được kiểm tra trực tiếp trên bản mẫu. [Đặc tả dự án](../../docs/requirements/PROJECT_CONTEXT.md)

## 4. Tính khả thi

Nhóm có sáu thành viên phụ trách sáu module nghiệp vụ. Hệ thống dùng React và TypeScript cho giao diện, Spring Boot cho nghiệp vụ chính, FastAPI cho AI, Django cho thống kê và PostgreSQL để lưu dữ liệu. Các dịch vụ chạy cục bộ bằng Docker Compose trên máy cá nhân. Nhóm sử dụng mô hình ngôn ngữ qua API tương thích OpenAI, không cần huấn luyện mô hình. Khi mở rộng, chi phí sẽ phụ thuộc vào lượng gọi API, hạ tầng và công duy trì nội dung. Nhóm chưa có số đo chi phí theo lượt hỏi hoặc theo tải sử dụng. [Phân công module](../../docs/MODULES.md) · [Hướng dẫn demo](../../docs/DEMO.md)

Trên demo ngày 11/12, nhóm đối chiếu được nội dung tiếng Việt của **984/984 đoạn** với ZIP v6. Kho có **244 bài nguồn ngoài dữ liệu giả lập**. Khi xét đồng thời trạng thái bài, nguồn và bản dịch, **115 đoạn** đủ điều kiện truy hồi. Khách đã mở được một bài WHO có ngày xác minh. Một lượt chat qua API trả ba nguồn trước khi chuyển sang phản hồi dự phòng do mô hình bị tắt. Những quan sát này chứng minh được khâu nạp và lọc dữ liệu. Để đánh giá chất lượng truy hồi, nhóm còn phải đối chiếu kết quả với tập câu hỏi có tài liệu đúng đã gán nhãn. [Kiểm tra kho v6](https://kimluanlu95.atlassian.net/browse/SCRUM-48?focusedCommentId=10221) · [Biên bản demo](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10226)

## 5. Rủi ro và biện pháp giảm thiểu

| Rủi ro | Biện pháp và việc còn thiếu |
| --- | --- |
| Bỏ sót dấu hiệu khẩn cấp hoặc trả lời sai phạm vi | Nhóm đã nhập đủ 12 quy tắc nghiệp vụ qua UC-16, đối chiếu 7 trường với bản nguồn và bàn giao 12 phiên bản cho Giang qua UC-17. Khi bàn giao, cả 12 đang chờ duyệt và số quy tắc hoạt động là 0. Sau khi duyệt và xác minh phiên bản đang chạy, cần đo M-01 trên 30 ca cấp cứu có nhãn, mục tiêu ít nhất 27/30. [Biên bản bàn giao](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/237) · [SCRUM-131](https://kimluanlu95.atlassian.net/browse/SCRUM-131?focusedCommentId=10229) |
| Truy hồi sai nội dung, dịch sai hoặc dùng nguồn đã quá hạn rà soát | Giang (M2) đề nghị duyệt theo bài, xét điều kiện truy hồi trên từng đoạn và loại đoạn quá hạn rà soát. Thành (M4) đã gửi 16 câu hỏi tiếng Việt để thử truy hồi. Quỳnh (M1) đã phát hiện một lỗi đảo điều kiện có thể đổi ý nghĩa hướng dẫn trong đợt rà bản dịch. Duyệt tạm cho demo chưa xác nhận chất lượng y khoa của kho tri thức. [Đối chiếu kho tri thức](https://kimluanlu95.atlassian.net/browse/SCRUM-48?focusedCommentId=10221) · [Phản hồi M1 và M2 trong SCRUM-62](https://kimluanlu95.atlassian.net/browse/SCRUM-62) |
| Rò rỉ dữ liệu sức khỏe | Tài (M5) đánh giá khả năng ở mức trung bình và tác động rất cao. Điều 4 Nghị định 356/2025/NĐ-CP xếp tình trạng sức khỏe vào dữ liệu cá nhân nhạy cảm. Các biện pháp gồm kiểm tra quyền sở hữu hồ sơ, giới hạn dữ liệu gửi đi, loại nội dung sức khỏe khỏi nhật ký và kiểm thử truy cập chéo tài khoản. Nếu xử lý dữ liệu thật, nhóm cần rà soát quyền rút lại đồng ý và việc lưu, xóa dữ liệu tại nhà cung cấp và trong bản sao lưu. Chưa đủ căn cứ kết luận tuân thủ. [SCRUM-62](https://kimluanlu95.atlassian.net/browse/SCRUM-62) · [Luật 91/2025/QH15](https://vanban.chinhphu.vn/?docid=214590&pageid=27160) · [Nghị định 356/2025/NĐ-CP, Điều 4](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/01/356-nd.signed.pdf#page=3) |
| Quyền sử dụng nội dung NHS và WHO | Kho tri thức phục vụ demo nội bộ. Trước khi công bố, cần đối chiếu quyền dịch, ghi nguồn và phân phối theo điều khoản áp dụng cho từng tài liệu. [Điều khoản NHS](https://www.nhs.uk/our-policies/terms-and-conditions/) · [Bản quyền nội dung web WHO](https://www.who.int/about/policies/copyright-notice) |
| Tiến độ tích hợp và phụ thuộc dịch vụ | Phản hồi của Dũng (M3) về hồ sơ và chỉ số cho thấy tiến độ API, giao diện và thống kê cần được kiểm tra riêng. Ưu tiên xác minh luồng chính trên trình duyệt và đo thời gian trả lời khi kết nối nhà cung cấp mô hình. [Phạm vi và phân công M3](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/main/docs/MODULES.md) · [Kế hoạch kiểm thử](../../docs/testing/KE_HOACH_KIEM_THU.md) |

Các bằng chứng hiện có cho thấy bản mẫu khả thi để trình diễn nội bộ bằng dữ liệu giả lập. Việc phát hành công khai còn phụ thuộc vào kiểm duyệt chuyên môn đối với quy tắc và nội dung, kết quả đánh giá theo SRS, kiểm thử giao diện và xác minh các điều kiện bảo vệ dữ liệu, quyền sử dụng nguồn.

## 6. Kết quả demo và điều kiện chốt báo cáo

| Phạm vi | Bằng chứng đến ngày 11/12/2026 | Phần cần bổ sung |
| --- | --- | --- |
| UC-01 · Đăng ký | Trên Edge 158, bản `e1dc788` gửi đăng ký thành công (HTTP 202), nhận thư ở Mailpit và xác minh OTP (201). Đăng nhập bằng API và đọc tài khoản trả 200. [Biên bản OTP](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10227) | Nối đăng nhập qua giao diện với chat. |
| UC-10/11 · Tra cứu | Khách tìm được bài WHO trên Edge, đọc nguồn và ngày xác minh, lọc cơ sở theo tên, chuyên khoa, tỉnh và mở chi tiết. [Biên bản trình duyệt](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10226) | Hoàn tất ma trận trình duyệt và kích thước màn hình để tính M-12. |
| UC-12/13/14 · Lối sống | Trên Edge, đã áp dụng lộ trình, đánh dấu hoạt động, tải lại vẫn thấy, rồi bỏ đánh dấu. Đã tạo, tải lại và xóa nhắc WEB_PUSH ở trạng thái tắt. Phiên người dùng được thiết lập qua API. [Biên bản trình duyệt](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10226) | Xác nhận giao thông báo qua kênh đã cấu hình. |
| UC-19 · Thống kê | Trên Edge, phiên quản trị đổi bộ lọc 30 ngày sang 7 ngày và thấy bảng có 7 dòng. [Biên bản trình duyệt](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10226) | Kết quả trải nghiệm của người dùng thử sẽ ghi ở M-08. |
| UC-02/06/09 · Đăng nhập, chat và lịch sử | Backend đã có ca hai lượt cùng phiên. Lần kiểm tra demo gần nhất dừng trước luồng đăng nhập → chat trên giao diện. [Điểm dừng E2E](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10232) | Sau khi #227 và #228 tích hợp, Luân chạy hai lượt và mở lại đúng phiên để đối chiếu hai tin người dùng cùng hai phản hồi. [#232](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/232) |

### Chỉ số đánh giá và dữ liệu còn chờ

| Chỉ số | Đầu vào để Luân tổng hợp | Cách kết luận |
| --- | --- | --- |
| M-01 đến M-07 · Chất lượng và an toàn câu trả lời | Bộ ca được duyệt nhãn, kết quả chạy với phiên bản quy tắc và cấu hình mô hình có ghi nhận. [#67](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/67) | Áp dụng từng ngưỡng của kế hoạch kiểm thử. Số đoạn đã nạp và số quy tắc đã gửi duyệt chỉ mô tả tình trạng dữ liệu. |
| M-08 · Độ dễ dùng | Dũng bàn giao 5 phiếu SUS ẩn danh, điểm từng người, trung bình nhóm và vướng mắc theo UC. [#238](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/238) | So trung bình của 5 phiếu hợp lệ với 68/100. Chờ phiếu thực tế. |
| M-09 · Độ trễ | Quỳnh bàn giao bảng từng lượt, cỡ mẫu, lỗi và thời gian từ thao tác đến kết quả trên giao diện. [#68](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/68) | Báo trung vị, p90, lớn nhất và số lượt vượt ngưỡng theo kịch bản. Ngưỡng thao tác thường là 3 giây, chữ chat đầu tiên là 10 giây. Chờ số đo. |
| M-10/M-11 · Bảo mật và dữ liệu | Kết quả bộ kiểm thử quyền truy cập, báo cáo quét và rà log/payload đã khử định danh. [#66](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/66) | Báo tỷ lệ đạt, cảnh báo mức cao và số lần phát hiện dữ liệu nhạy cảm theo kế hoạch. Các ca quyền đã thử chỉ là bằng chứng từng phần. |
| M-12 · Tương thích | Ma trận luồng chính × trình duyệt × kích thước màn hình. [#65](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/65) | Tính tỷ lệ trên toàn bộ ma trận, mục tiêu ≥ 90%. Những lượt Edge ở trên chưa đủ mẫu số. |

Trước khi nộp, Luân ghép bảng khảo sát nhu cầu, kết quả thử ba câu trên Hello Bacsi, bằng chứng E2E và bảng số đo vào báo cáo nhóm. Điều kiện hoàn thành #71 là cả nhóm rà soát bản báo cáo. [Issue báo cáo](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/71) · [Kế hoạch kiểm thử](../../docs/testing/KE_HOACH_KIEM_THU.md)

Nguồn công khai trong bản thảo được đối chiếu ngày 07/12/2026. Phần quan sát Hello Bacsi và bằng chứng demo được bổ sung ngày 11/12/2026.
