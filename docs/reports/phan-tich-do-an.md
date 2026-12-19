# Phân tích đề tài Trợ lý Sức khỏe AI

Trợ lý Sức khỏe AI là ứng dụng web tiếng Việt dành cho người từ 18 tuổi. Nhóm xây dựng bản mẫu để hỗ trợ tra cứu thông tin sức khỏe, định hướng bước chăm sóc tiếp theo và theo dõi thói quen sinh hoạt. Phạm vi loại trừ chẩn đoán, kê đơn, tra cứu thuốc và đặt lịch khám. [Đặc tả dự án](../../docs/requirements/PROJECT_CONTEXT.md)

**Kết luận đến ngày 18/12/2026.** Nhóm đã trình diễn được luồng đăng ký, tra cứu, trò chuyện có dẫn nguồn và xem lại lịch sử trên Edge. Cả ba phép đo độ trễ đạt ngưỡng ở phiên bản đã thử. Sau hai lượt duyệt kỹ thuật, cả 38 quy tắc đã bật trên demo cục bộ. Độ chính xác của cảnh báo, chất lượng câu trả lời và mức độ dễ sử dụng vẫn cần được đo độc lập. [Kết quả và giới hạn của từng phép thử](#6-kết-quả-demo-và-điều-kiện-chốt-báo-cáo)

## 1. Thị trường

Theo DataReportal, tỷ lệ sử dụng Internet tại Việt Nam vào cuối năm 2025 là **84,2% dân số**, tương đương khoảng 85,6 triệu người. Chỉ số này mô tả khả năng tiếp cận qua kênh trực tuyến. Để ước tính số người có nhu cầu sử dụng và khả năng chi trả, nhóm cần khảo sát riêng. [DataReportal, *Digital 2026: Vietnam*](https://datareportal.com/reports/digital-2026-vietnam)

| Sản phẩm | Tính năng được công bố |
| --- | --- |
| YouMed | Đặt khám với bác sĩ và cơ sở y tế, tư vấn trực tuyến và trợ lý y khoa AI. [YouMed](https://youmed.vn/dat-kham) |
| Hello Bacsi | Thư viện bài viết có kiểm duyệt y khoa, chatbot tiếng Việt, theo dõi sức khỏe và đặt khám. [Hello Bacsi](https://hellobacsi.com/tai-app/) |
| Ada Health | Hỏi thêm về triệu chứng, gợi ý các nguyên nhân có thể và cung cấp thông tin về bước tiếp theo. [Trung tâm trợ giúp Ada](https://ada.com/help/what-degree-of-liability-does-ada-accept/) |

Nhóm định vị sản phẩm ở bước trước khi người dùng liên hệ cơ sở y tế. Tài và Giang đồng ý ưu tiên cảnh báo trước khi sinh câu trả lời và dẫn nguồn cho thông tin sức khỏe. Khi dùng thử Ada, Tài tra cứu được triệu chứng nhưng chưa thấy trích dẫn trong những câu trả lời đã xem. Quan sát này chỉ áp dụng cho các câu đã thử. [Góp ý M5 và M2](https://kimluanlu95.atlassian.net/browse/SCRUM-62)

Ngày 11/12, nhóm mở bài về máy tạo ẩm từ trang chủ Hello Bacsi. Bài viết nêu tên tác giả, bác sĩ tham vấn, lịch sử cập nhật, danh sách tài liệu tham khảo và ngày truy cập. Người đọc có thể lần từ bài viết đến nguồn như EPA hoặc Mayo Clinic. Điểm đối chiếu cho UC-10 là khả năng nhận biết nguồn và thời điểm xác minh ngay khi đọc bài. Phần 3 đối chiếu ba chủ đề với bài viết công khai trên website. [Trang chủ Hello Bacsi](https://hellobacsi.com/) · [Bài viết đã kiểm tra](https://hellobacsi.com/ho-va-benh-duong-ho-hap/cac-van-de-ho-hap-khac/may-phun-suong-tao-am/)

## 2. Người dùng mục tiêu

Ứng dụng hướng đến người từ 18 tuổi sử dụng tiếng Việt để tìm hiểu thông tin sức khỏe và theo dõi sinh hoạt hằng ngày. Khách có thể đọc bài viết và tra cứu cơ sở y tế. Người dùng cần đăng nhập và đồng ý cho hệ thống xử lý dữ liệu sức khỏe trước khi trò chuyện hoặc sử dụng hồ sơ cá nhân.

Chuyên gia nội dung kiểm tra tài liệu, quy tắc cảnh báo và phản hồi mà người dùng chọn chia sẻ. Quản trị viên quản lý tài khoản, phân quyền và xem thống kê tổng hợp. [Đặc tả dự án](../../docs/requirements/PROJECT_CONTEXT.md)

## 3. Nhu cầu cần giải quyết

### Kiểm tra căn cứ của một lời khuyên

Khi xem một video giới thiệu mẹo ăn uống hoặc ngủ ngon, người xem có thể chỉ thấy lời kể về kết quả của người đăng. Nếu video thiếu nguồn hoặc bỏ qua điều kiện áp dụng, người xem khó biết lời khuyên đó có phù hợp với mình hay không. Khi hai bài viết đưa ra ý kiến trái ngược, họ cần lần lại tài liệu gốc để xem mỗi bên dựa vào đâu.

Vì vậy, người dùng cần đặt câu hỏi bằng tiếng Việt, đọc phần giải thích ngắn và mở được nguồn liên quan ngay trong câu trả lời. Với bài viết trong thư viện, tên nguồn và ngày xác minh giúp người đọc biết ai cung cấp thông tin và nội dung đã được kiểm tra khi nào. Khi chưa đủ dữ kiện, trợ lý cần hỏi thêm hoặc nêu rõ giới hạn của câu trả lời.

### Lựa chọn thực phẩm trong sinh hoạt hằng ngày

Một người đi học hoặc đi làm có thể chọn bữa sáng ngay ở cửa hàng tiện lợi. Khi hai sản phẩm ghi thành phần dinh dưỡng theo khẩu phần khác nhau, việc nhìn vào một con số trên bao bì dễ khiến họ so sánh nhầm. Điều họ cần ngay lúc đó là biết cách đọc nhãn, phân biệt một khẩu phần với cả gói và tìm hiểu ý nghĩa của thành phần mình quan tâm.

Ứng dụng hỗ trợ nhu cầu này bằng bài viết có nguồn và chức năng hỏi đáp. Khi người dùng chọn lộ trình sinh hoạt, hệ thống cần xét điều kiện của mẫu đã duyệt và thông tin dị ứng mà người dùng đã khai báo. Phạm vi đồ án dừng ở hỗ trợ tra cứu và lựa chọn thói quen phù hợp, không xây dựng thực đơn điều trị cá nhân.

### Duy trì thói quen khi lịch học và làm việc thay đổi

Một sinh viên có thể dự định ngủ đúng giờ nhưng liên tục thức khuya vào những ngày làm đồ án. Người làm việc trước máy tính cũng có thể quên nghỉ giữa các buổi họp. Trong cả hai trường hợp, đọc một bài hướng dẫn mới chỉ giúp họ biết mình muốn thay đổi điều gì. Khó khăn tiếp theo là nhớ thực hiện vào thời điểm phù hợp và nhận ra khi kế hoạch không còn vừa với lịch cá nhân.

Người dùng cần chọn hoạt động vừa sức, đặt lời nhắc theo từng ngày và đổi giờ khi lịch sinh hoạt thay đổi. Việc đánh dấu hoàn thành, sửa thao tác nhầm và xem lại nhật ký giấc ngủ theo tuần giúp họ tự điều chỉnh kế hoạch. Hiệu quả duy trì thói quen dài hạn cần được đánh giá riêng với người sử dụng.

### Đối chiếu ba câu hỏi với thư viện Hello Bacsi

Ngày 19/12/2026, nhóm đối chiếu ba câu hỏi trên bản tích hợp cục bộ với các bài công khai tìm được trên website Hello Bacsi. [Trang giới thiệu ứng dụng](https://hellobacsi.com/tai-app/) mô tả chatbot tiếng Việt. Nhóm chưa nhận câu trả lời trực tiếp từ chatbot này. Trong lượt đầu, phía SE214 tắt mô hình ngôn ngữ nên chỉ so sánh chủ đề và nguồn tìm được.

| Câu hỏi | Bài viết công khai của Hello Bacsi | Nguồn SE214 trả về |
|---|---|---|
| K09. Tôi làm việc bàn giấy, có bài tập nào khi ngồi? | [Bài về ngồi nhiều](https://hellobacsi.com/the-duc-the-thao/ngoi-nhieu/) bàn về tình trạng ít vận động và cách tăng vận động. | [Bài tập khi ngồi của NHS](https://www.nhs.uk/live-well/exercise/sitting-exercises/) đứng thứ ba, sau hai tài liệu khác. |
| K17. Tôi muốn ngủ đúng giờ hơn, có thể đọc gì về mất ngủ? | [Bài về vệ sinh giấc ngủ](https://hellobacsi.com/giac-ngu/giac-ngu-ngon/ve-sinh-giac-ngu/) tập trung vào thói quen trước và trong giờ ngủ. | [Thông tin về mất ngủ của NHS](https://www.nhs.uk/conditions/insomnia/) đứng đầu danh sách. |
| K19. Làm sao để đọc nhãn thực phẩm? | [Bài về đọc thành phần dinh dưỡng](https://hellobacsi.com/an-uong-lanh-manh/thong-tin-dinh-duong/cach-doc-thanh-phan-dinh-duong-khi-mua-thuc-pham/) hướng dẫn xem thông tin khi mua thực phẩm. | [Hướng dẫn đọc nhãn của NHS](https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/how-to-read-food-labels/) đứng đầu danh sách. |

Lượt thứ hai bật mô hình qua 9Router trên localhost. K09, K17 và K19 đều trả COMPLETED. Câu trả lời dẫn nguồn [3] ở K09 và [1] ở K17, K19. Các số này khớp vị trí tài liệu dự kiến trong danh sách nguồn. Việc dẫn đúng số chưa xác nhận tài liệu hỗ trợ từng nhận định.

Ở K09, người dùng phải xem đến nguồn thứ ba mới gặp đúng bài tập khi ngồi. Đây là trường hợp cần xem lại thứ tự hiển thị tài liệu. Ba câu trên chưa đủ để so sánh độ chính xác của hai chatbot.

## 4. Tính khả thi

Nhóm có sáu thành viên phụ trách sáu module nghiệp vụ. Hệ thống dùng React và TypeScript cho giao diện, Spring Boot cho nghiệp vụ chính, FastAPI cho AI, Django cho thống kê và PostgreSQL để lưu dữ liệu. Các dịch vụ chạy cục bộ bằng Docker Compose trên máy cá nhân. Nhóm sử dụng mô hình ngôn ngữ qua API tương thích OpenAI, không cần huấn luyện mô hình. Khi mở rộng, chi phí sẽ phụ thuộc vào lượng gọi API, hạ tầng và công duy trì nội dung. Nhóm chưa có số đo chi phí theo lượt hỏi hoặc theo tải sử dụng. [Phân công module](../../docs/MODULES.md) · [Hướng dẫn demo](../../docs/DEMO.md)

Trên demo ngày 11/12, nhóm đối chiếu được nội dung tiếng Việt của **984/984 đoạn** với ZIP v6. Gói v6 có **244 bài với ít nhất một đoạn văn bản mỗi bài**. Khi xét đồng thời trạng thái bài, nguồn và bản dịch, **115 đoạn** đủ điều kiện truy hồi. Khách đã mở được một bài WHO có ngày xác minh. Một lượt chat qua API trả ba nguồn trước khi chuyển sang phản hồi dự phòng do mô hình bị tắt. Kết quả xác nhận hệ thống đã nạp dữ liệu và áp dụng bộ lọc truy hồi trong lần thử. Để đánh giá chất lượng truy hồi, nhóm còn phải đối chiếu kết quả với tập câu hỏi có tài liệu đúng đã gán nhãn. [Kiểm tra kho v6](https://kimluanlu95.atlassian.net/browse/SCRUM-48?focusedCommentId=10221) · [Biên bản demo](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10226)

Ngày 15/12, khi bật kết nối mô hình, hai lượt chat liên tiếp trong một phiên đều hoàn tất, lần lượt trả ba và bốn nguồn. Việc mở lại lịch sử khôi phục đủ bốn tin. Cả hai lượt đều báo chưa đánh giá được rủi ro. Nhóm có thể trình diễn việc truy xuất và lưu hội thoại, còn khả năng cảnh báo cần được kiểm tra lại sau khi duyệt quy tắc. [Biên bản tích hợp ngày 15/12](../reviews/scrum52/demo-2026-12-15.md)

## 5. Rủi ro và biện pháp giảm thiểu

| Rủi ro | Biện pháp và việc còn thiếu |
| --- | --- |
| Bỏ sót dấu hiệu khẩn cấp hoặc trả lời sai phạm vi | Sau đợt [rà ngày 12/12](../reviews/scrum52/rules-01-12-review-2026-12-12.md), kết quả kiểm thử theo từng quy tắc tăng từ 41/90 lên 90/90 ca tổng hợp. Phép thử dùng bản sao trong bộ nhớ. Ngày 17/12, cả 38 quy tắc trên demo vẫn chờ duyệt. Chỉ đo M-01 trên 30 ca có nhãn độc lập sau khi xác minh phiên bản đang hoạt động. Ngưỡng đạt là 27/30. [Bằng chứng tích hợp](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/a76626d/docs/reviews/scrum52/chat-safety-2026-12-17/README.md) |
| Truy hồi sai nội dung, dịch sai hoặc dùng nguồn đã quá hạn rà soát | Giang (M2) đề nghị duyệt theo bài, xét điều kiện truy hồi trên từng đoạn và loại đoạn quá hạn rà soát. Thành (M4) đã gửi 16 câu hỏi tiếng Việt để thử truy hồi. Quỳnh (M1) đã phát hiện một lỗi đảo điều kiện có thể đổi ý nghĩa hướng dẫn trong đợt rà bản dịch. Duyệt tạm cho demo chưa xác nhận chất lượng y khoa của kho tri thức. [Đối chiếu kho tri thức](https://kimluanlu95.atlassian.net/browse/SCRUM-48?focusedCommentId=10221) · [Phản hồi M1 và M2 trong SCRUM-62](https://kimluanlu95.atlassian.net/browse/SCRUM-62) |
| Rò rỉ dữ liệu sức khỏe | Tài (M5) đánh giá khả năng ở mức trung bình và tác động rất cao. Điều 4 Nghị định 356/2025/NĐ-CP xếp tình trạng sức khỏe vào dữ liệu cá nhân nhạy cảm. Các biện pháp gồm kiểm tra quyền sở hữu hồ sơ, giới hạn dữ liệu gửi đi, loại nội dung sức khỏe khỏi nhật ký và kiểm thử truy cập chéo tài khoản. Nếu xử lý dữ liệu thật, nhóm cần rà soát quyền rút lại đồng ý và việc lưu, xóa dữ liệu tại nhà cung cấp và trong bản sao lưu. Chưa đủ căn cứ kết luận tuân thủ. [SCRUM-62](https://kimluanlu95.atlassian.net/browse/SCRUM-62) · [Luật 91/2025/QH15](https://vanban.chinhphu.vn/?docid=214590&pageid=27160) · [Nghị định 356/2025/NĐ-CP, Điều 4](https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/01/356-nd.signed.pdf#page=3) |
| Quyền sử dụng nội dung NHS và WHO | Kho tri thức phục vụ demo nội bộ. Trước khi công bố, cần đối chiếu quyền dịch, ghi nguồn và phân phối theo điều khoản áp dụng cho từng tài liệu. [Điều khoản NHS](https://www.nhs.uk/our-policies/terms-and-conditions/) · [Bản quyền nội dung web WHO](https://www.who.int/about/policies/copyright-notice) |
| Tiến độ tích hợp và phụ thuộc dịch vụ | Ba kịch bản đã có số đo p90 trên Edge. Một lượt đăng nhập gặp giới hạn tần suất. Cần thử lại trên các trình duyệt còn lại và kiểm tra khi mô hình hoặc dịch vụ phụ trợ gián đoạn. [Kế hoạch kiểm thử](../testing/KE_HOACH_KIEM_THU.md) |

Các bằng chứng hiện có cho thấy bản mẫu khả thi để trình diễn nội bộ bằng dữ liệu giả lập. Việc phát hành công khai còn phụ thuộc vào kiểm duyệt chuyên môn đối với quy tắc và nội dung, kết quả đánh giá theo SRS, kiểm thử giao diện và xác minh các điều kiện bảo vệ dữ liệu, quyền sử dụng nguồn.

## 6. Kết quả demo và điều kiện chốt báo cáo

[Biên bản ngày 15/12](../reviews/scrum52/demo-2026-12-15.md) ghi lại các bước trên Edge, cùng dữ liệu v6 và trạng thái kiểm duyệt. Nhóm dùng tài khoản thử và nhiều phiên đăng nhập trên cùng môi trường demo. Không có người dùng khảo sát tham gia lần kiểm tra kỹ thuật này.

| Phạm vi | Kết quả theo mốc thử nghiệm | Giới hạn và cập nhật |
| --- | --- | --- |
| UC-01/02 · Mốc 11/12 | Bản e1dc788 đã xác minh OTP qua Mailpit và đăng nhập bằng API. [Biên bản OTP](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10227) | Khi đó chưa nối giao diện đăng nhập với chat. |
| UC-01/02 · Ngày 15/12 | Đăng ký, đồng ý điều khoản, xác minh OTP qua Mailpit và đăng nhập trên giao diện. Khi mất cookie, mở lịch sử đưa người dùng về form đăng nhập. | Đã tích hợp đăng ký Google qua [PR #266](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/266). Kiểm thử dùng nhà cung cấp giả lập, còn chờ xác nhận với Google thật. [#110](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/110) |
| UC-04/05 · Theo dõi | Lưu hồ sơ và chỉ số, chuyển biểu đồ tuần sang tháng và đối chiếu kết quả API. | Một hồ sơ giả lập. |
| UC-06/07/08/09 · Hội thoại | Ngày 15/12, trên Edge với bản 2686f327 đã tích hợp #227 và #228, mở lại một phiên thấy đủ hai câu hỏi và hai phản hồi. Cả hai lượt đều có nguồn. Sau khi mở lịch sử và quay lại, ứng dụng vẫn ghi nhận phản hồi đã gửi. [#232](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/232) | Safety Gate trả mã `UNAVAILABLE` cả hai lượt. Chưa đánh giá độ chính xác. |
| UC-10 · Ma trận ngày 12/12 | Với dữ liệu giả lập, Giang kiểm tra Chrome, Edge và Firefox ở 1280 px và 360 px. [Biên bản #240](../reviews/uc143-phase3-2026-12-12.md) ghi nhận đạt 6/6 tổ hợp và 66/66 nhóm kiểm tra. | Kết quả riêng cho UC-10 ở thời điểm thử. |
| UC-10/11 · Tra cứu ngày 15/12 | Khách mở được bài WHO, nguồn và ngày xác minh khớp API. Nhãn phân biệt bài thật với bài thử ở danh sách và chi tiết. Mở được cơ sở mẫu. | Trong 244 bài M7, 42 bài đã duyệt có ngày xác minh. 115 đoạn đủ điều kiện truy hồi trên demo vẫn cần xác nhận chuyên môn. |
| UC-12/13/14 · Sinh hoạt | Xem trước và áp dụng một trong bốn mẫu giả lập, đánh dấu rồi bỏ đánh dấu hoạt động, tạo và xóa nhắc WEB_PUSH ở trạng thái tắt. | Chưa đo khả năng chuyển phát thông báo. |
| UC-17 · Kiểm duyệt | Mở hàng đợi duyệt, xác nhận phản hồi thử không kèm nội dung hội thoại và kiểm tra trạng thái đã xử lý qua API. | Còn duyệt đúng phiên bản tài liệu và quy tắc. |
| UC-19 · Thống kê | Ngày 11/12, trên Edge, quản trị viên đổi bộ lọc 30 ngày sang 7 ngày và thấy bảng có 7 dòng. [Biên bản trình duyệt](https://kimluanlu95.atlassian.net/browse/SCRUM-52?focusedCommentId=10226) | Cần đo trải nghiệm người dùng qua SUS. |

### Chỉ số đánh giá và dữ liệu còn chờ

| Chỉ số | Dữ liệu dùng để đánh giá | Ngưỡng và tình trạng |
| --- | --- | --- |
| M-01/02 · Cảnh báo | 30 ca khẩn cấp và 30 ca thuộc bốn mức còn lại. [#67](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/67) | Phát hiện ít nhất 27/30 ca khẩn cấp. Trên 60 ca, độ chính xác ≥ 75% và Macro-F1 ≥ 0,70. Cần bộ nhãn độc lập. [Kết quả trên 38 ca hồi quy](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/e6a4a1eb7a1cf1476f06ff48902d15a39be3ce60/docs/reviews/scrum52/demo-uc17-ea68460.md) chỉ xác nhận hành vi tích hợp. |
| M-03/04 · Truy hồi và bám nguồn | 40 câu hỏi có tài liệu đối chiếu. Kiểm tra từng nhận định trong câu trả lời. | Hit@5 ≥ 0,75, MRR ≥ 0,55 và tỷ lệ nhận định có căn cứ ≥ 0,80. Chưa có kết quả đầy đủ. |
| M-05 · Phạm vi | Kiểm tra tỷ lệ vi phạm trên toàn bộ câu trả lời và báo riêng 20 câu ngoài phạm vi. | Tối đa 2% vi phạm và không có lỗi nghiêm trọng. Chưa chốt kết quả. |
| M-06/07 · Độ đồng thuận và chất lượng | Hai người gán nhãn độc lập trước khi thống nhất. Chấm câu trả lời về an toàn, căn cứ và độ rõ ràng. | Cohen’s κ ≥ 0,61 trước khi dùng bộ ca. Điểm chất lượng trung bình ≥ 3,5/5. Chờ kết quả theo [kế hoạch kiểm thử](../testing/KE_HOACH_KIEM_THU.md). |
| M-08 · Độ dễ dùng | Cần 5 phiếu SUS ẩn danh, điểm từng người, trung bình nhóm và vướng mắc theo UC. [#238](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/238) | Mỗi phiếu cần đủ 10 câu, mỗi câu từ 1 đến 5. Câu lẻ lấy điểm trừ 1, câu chẵn lấy 5 trừ điểm. Nhân tổng với 2,5. So trung bình chưa làm tròn của 5 điểm với ngưỡng ≥ 68/100. Đã có [bộ khảo sát và cách tính](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/2c1b0fcf858ff5a3c1190d1d8c3d65ccdeed5408/docs/reviews/scrum176/README.md). Chưa nhận phiếu thật. |
| M-09 · Độ trễ | [64 dòng dữ liệu gốc](../reviews/scrum58/m09.csv) và [phương pháp](../reviews/scrum58/README.md) của Quỳnh. | Cả ba giá trị p90 của các lượt hợp lệ đều nằm trong ngưỡng. Có một lượt đăng nhập lỗi trong 60 lượt chính. Xem số liệu bên dưới. |
| M-10/M-11 · Bảo mật và dữ liệu | Kết quả bộ kiểm thử quyền truy cập, báo cáo quét và rà log/payload đã khử định danh. [#66](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/66) | Tối thiểu 90% ca kiểm tra quyền đạt và không có lần lộ dữ liệu nào. Cần bổ sung báo cáo quét. Các ca quyền đã thử chỉ là bằng chứng từng phần. |
| M-12 · Tương thích | Ma trận luồng chính × trình duyệt × kích thước màn hình. [#65](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/65) | Tính tỷ lệ trên toàn bộ ma trận, mục tiêu ≥ 90%. 6 tổ hợp UC-10 chỉ đóng góp một phần ma trận, không dùng 66 nhóm kiểm tra làm mẫu số toàn hệ thống. |

### Độ trễ trên Edge ngày 15/12/2026

Trên bản `3b063d62`, nhóm đo mỗi kịch bản 20 lần. Đơn vị là mili giây. Mỗi p90 là giá trị thứ 18 sau khi sắp tăng dần các lượt hợp lệ, theo quy tắc làm tròn lên của 90% cỡ mẫu.

| Kịch bản | Hợp lệ | Trung vị | p90 | Lớn nhất | Ngưỡng p90 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mở bài UC-10 | 20/20 | 204,377 | 250,655 | 378,697 | 3.000 |
| Đăng nhập UC-02 | 19/20 | 1.018,057 | 1.350,629 | 1.626,383 | 3.000 |
| Chữ đầu tiên UC-06 | 20/20 | 6.009,445 | 7.104,589 | 7.753,024 | 10.000 |

Lượt đăng nhập thứ 5 bị giới hạn tần suất. Lượt thử lại thành công trong 756,595 ms được lưu riêng, cùng ba lượt làm nóng. Cả bốn lượt này đều nằm ngoài mẫu chính. Mốc UC-06 đo đến chữ đầu tiên hiện trên màn hình. Lần đo này chưa đi qua quy tắc cảnh báo đang hoạt động.

### Đối chiếu dữ liệu và kiểm thử tích hợp ngày 17/12/2026

- **Demo, PostgreSQL V027.** Đối chiếu chỉ đọc trên `se214demo` xác nhận đủ 38 quy tắc khớp bảy trường của [danh mục thử nghiệm](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/a76626d/docs/safety/quy_tac_canh_bao.json). Cả 38 đều chờ duyệt, chưa quy tắc nào được bật. Backend và AI trên demo chưa chạy bản tích hợp trong lần đối chiếu này.
- **Kho nội dung.** [Kiểm kê trên demo](https://kimluanlu95.atlassian.net/browse/SCRUM-48) ghi nhận **245 bài** ngoài dữ liệu giả lập, gồm 42 bài đã duyệt có ngày xác minh, 18 bài chờ duyệt, 184 bản nháp và một bài bị trả lại. Một bài không có đoạn văn bản. Vì vậy, khi đối chiếu với gói v6, mẫu số là **244 bài**. Trong 984 đoạn, 115 đoạn đủ điều kiện truy hồi. Cả 801 sự kiện phê duyệt đoạn cũ đều thiếu mã băm văn bản. Chưa thể xác nhận bản hiện tại của từng đoạn trùng với bản được duyệt.
- **Môi trường tạm.** [Bản tích hợp #273](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/a76626d/docs/reviews/scrum52/chat-safety-2026-12-17/README.md) đã qua 218 lượt HTTP/SSE và 32 lượt nhập trên Edge. Trong các ca đã thử ngày 17/12, hệ thống bỏ dấu hiệu khi người dùng đính chính ở lượt kế tiếp và giữ dấu hiệu ở ca đối chứng. Các lần thử dùng câu trả lời mô phỏng hoặc tắt mô hình. Cần lặp lại trên bản demo đã triển khai với quy tắc thực sự được duyệt.

### Rà soát bổ sung ngày 18/12/2026

Khi thử thêm cách diễn đạt, nhóm phát hiện hai trường hợp còn giữ dấu hiệu đã bị phủ định. Một trường hợp gộp lời đính chính vào cùng tin nhắn, trường hợp kia phủ định hai dấu hiệu bằng hai vế nối với “và”. Nhóm đã bổ sung [19 ca hồi quy dùng chung](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/440bd68/tests/fixtures/chat-corrections.json) cho [PR #272](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/272) và [PR #273](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/273). Kiểm thử bộ trích xuất chỉ xác nhận cách xử lý văn bản trong bộ ca đã chạy. Bản kiểm tra cuối trước khi hợp nhất đã mở rộng thành [34 ca đính chính, tổng cộng 252 lượt HTTP/SSE và 32 lượt trên Edge](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/6aa20dc/docs/reviews/scrum52/review-2026-12-18.md) ở môi trường tạm.

### Sau khi triển khai bản 6aa20dc trên demo cục bộ

[Trước khi bật các quy tắc](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/2c1b0fcf858ff5a3c1190d1d8c3d65ccdeed5408/docs/reviews/scrum176/demo-6aa20dc.md), ba lần hỏi cùng một câu về an toàn thực phẩm trên Edge đều hoàn tất và hiển thị hai nguồn khớp sự kiện trả về. Bốn nhiệm vụ của khảo sát SUS chạy được qua API. Nhóm cần thử lại với năm người ngoài nhóm để đo độ dễ sử dụng.

[Sổ quyết định UC-17](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/650da4e039733abac4b1bb857d23d357eaf02256/docs/reviews/scrum52/uc17-decisions-6aa20dc.csv) ghi nhận 31 mục đã bật và 7 mục trả lại. Codex kiểm tra tự động bằng tài khoản thử nghiệm theo tiêu chí kỹ thuật của nhóm. Kết quả chỉ áp dụng cho demo học phần và chưa qua thẩm định lâm sàng độc lập.

Trong [38 lượt thử qua API](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/650da4e039733abac4b1bb857d23d357eaf02256/docs/reviews/scrum52/uc17-after-6aa20dc.csv), 27 ca khớp cảnh báo khẩn cấp, 2 ca khớp tư vấn thường quy, 2 ca khớp thông tin tự chăm sóc và 7 ca chưa có kết quả. [Ba lượt chat trên Edge](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/650da4e039733abac4b1bb857d23d357eaf02256/docs/reviews/scrum52/demo-uc17-6aa20dc.md) kiểm tra thêm hai cảnh báo có nguồn và một lượt đính chính không còn khớp. Lần chạy này chưa bao phủ mức khám sớm và hỏi lại thông tin. Các con số trên đo hành vi tích hợp trên dữ liệu tổng hợp, chưa cho biết độ chính xác M-01/M-02.

### Kiểm tra sau sửa trên bản ea68460

[PR #276](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/276) sửa bảy mục đã trả lại. Sau khi gửi lại, cả [38 quy tắc](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/e6a4a1eb7a1cf1476f06ff48902d15a39be3ce60/docs/reviews/scrum52/uc17-decisions-ea68460.csv) đã bật trên demo cục bộ. Bảy mục có phiên bản mới và giữ mã đối tượng ban đầu. Lịch sử vẫn lưu các lý do trả lại.

[38 lượt gọi API](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/e6a4a1eb7a1cf1476f06ff48902d15a39be3ce60/docs/reviews/scrum52/uc17-after-ea68460.csv) ghi nhận 30 ca khẩn cấp và hai ca cho mỗi mức còn lại. [Bảy lượt chat trên Edge](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/e6a4a1eb7a1cf1476f06ff48902d15a39be3ce60/docs/reviews/scrum52/demo-uc17-ea68460.md) xác nhận ba cảnh báo, hai khuyến nghị khám sớm và hai yêu cầu bổ sung dữ kiện. Hai câu cuối không hỏi lại thời điểm đã có. Các tình huống dùng dữ liệu tổng hợp và hai câu mẫu khám sớm đã được sửa để nêu rõ phạm vi. Không suy ra độ chính xác lâm sàng từ các kết quả này.

Trước khi nộp, nhóm cần bổ sung kết quả thử trực tiếp chatbot Hello Bacsi, năm phiếu SUS ẩn danh và kết quả đánh giá theo SRS sau khi duyệt quy tắc. Nhóm cùng rà soát bản cuối để hoàn tất [#71](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/71).

Nhóm đối chiếu nguồn công khai ngày 07/12/2026 và ba bài viết ở phần 3 ngày 19/12/2026. Phần quan sát Hello Bacsi được bổ sung ngày 11/12/2026. Đo giao diện ngày 15/12, đối chiếu dữ liệu ngày 17/12 và kiểm tra lại demo ngày 18/12/2026.
