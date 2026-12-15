# Test case theo 19 UC

Đi kèm [KE_HOACH_KIEM_THU.md](KE_HOACH_KIEM_THU.md). Mỗi UC có ca cho luồng chính, luồng phụ và ngoại lệ, theo đặc tả UC. Cột **Liên quan** ghi luồng trong đặc tả (A = luồng chính, A1… = luồng phụ), NFR và metric.

Cách ghi kết quả: chép bảng sang file kết quả của đợt chạy, điền cột **KQ** bằng `Đạt`, `Không đạt` hoặc `Chặn`, kèm số issue nếu Không đạt. Không sửa nội dung ca trong file này khi đang chạy.

Vai trò: **K** Khách, **ND** Người dùng, **CG** Chuyên gia nội dung, **QT** Quản trị viên. Tài khoản lấy theo [DEMO.md](../DEMO.md).

## UC-01 Đăng ký tài khoản

| Mã       | Vai trò | Bước và dữ liệu                                                                                                               | Kết quả mong đợi                                                                                    | Liên quan            | KQ  |
| -------- | ------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------- | --- |
| TC-01-01 | K       | Mở Đăng ký, nhập email mới, mật khẩu hợp lệ, tick đủ 4 xác nhận (điều khoản, xử lý dữ liệu, không chẩn đoán, đủ 18 tuổi), gửi | Yêu cầu nhập mã xác minh email; sau khi xác minh, tài khoản có vai trò Người dùng và bản ghi đồng ý | A, NFR-05            |     |
| TC-01-02 | K       | Bỏ trống email, nhập email sai định dạng, mật khẩu quá ngắn                                                                   | Báo đúng trường lỗi; không tạo tài khoản                                                            | A1, NFR-13           |     |
| TC-01-03 | K       | Đăng ký bằng email đã có tài khoản                                                                                            | Báo tài khoản đã tồn tại hoặc hướng sang đăng nhập; không tạo bản trùng                             | A2                   |     |
| TC-01-04 | K       | Bỏ tick "đủ 18 tuổi" (lặp lại với từng xác nhận bắt buộc)                                                                     | Không cho hoàn tất đăng ký                                                                          | A3                   |     |
| TC-01-05 | K       | Chọn đăng ký Google/Facebook khi nhà cung cấp chưa cấu hình hoặc hủy giữa chừng                                               | Báo chưa hoàn tất, cho chọn cách khác; không tạo tài khoản                                          | B, A4                |     |
| TC-01-06 | K       | Sau TC-01-01, kiểm tra DB và log backend                                                                                      | Mật khẩu chỉ lưu dạng băm; log không có mật khẩu                                                    | NFR-05, NFR-08, M-11 |     |

## UC-02 Đăng nhập, đăng xuất

| Mã       | Vai trò | Bước và dữ liệu                                                  | Kết quả mong đợi                                                                              | Liên quan       | KQ  |
| -------- | ------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------- | --- |
| TC-02-01 | ND      | Đăng nhập đúng email, mật khẩu                                   | Vào giao diện Người dùng trong ≤ 3 giây                                                       | A, NFR-01, M-09 |     |
| TC-02-02 | CG, QT  | Đăng nhập bằng tài khoản Chuyên gia, rồi Quản trị viên           | Mỗi vai trò thấy menu của mình; vẫn dùng được tính năng cá nhân                               | A.7             |     |
| TC-02-03 | K       | Sai mật khẩu nhiều lần liên tiếp                                 | Thông báo chung, không lộ email có tồn tại; sau số lần giới hạn thì tạm khóa đăng nhập        | A1, NFR-05      |     |
| TC-02-04 | ND      | Đăng nhập tài khoản đã bị Quản trị viên khóa                     | Từ chối đăng nhập                                                                             | A1              |     |
| TC-02-05 | ND      | Đăng xuất, rồi bấm Back của trình duyệt và mở lại trang riêng tư | Về giao diện chưa đăng nhập; không xem lại được dữ liệu riêng                                 | B, A3           |     |
| TC-02-06 | K       | Quên mật khẩu với email có và không có tài khoản                 | Cùng một thông báo chung cho cả hai trường hợp                                                | C.2, A6         |     |
| TC-02-07 | K       | Dùng mã khôi phục sai, hết hạn, hoặc đã dùng                     | Từ chối đổi mật khẩu, yêu cầu tạo yêu cầu mới (kiểm bằng test backend nếu demo không có SMTP) | A4, A5          |     |

## UC-03 Quản lý tài khoản cá nhân

| Mã       | Vai trò | Bước và dữ liệu                                                                                     | Kết quả mong đợi                                                                   | Liên quan | KQ  |
| -------- | ------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------- | --- |
| TC-03-01 | ND      | Mở Tài khoản, sửa họ tên và số điện thoại hợp lệ, lưu                                               | Chỉ báo "đã lưu" sau khi server trả thành công; tải lại trang vẫn thấy giá trị mới | A, NFR-01 |     |
| TC-03-02 | ND      | Nhập số điện thoại sai định dạng                                                                    | Báo đúng trường lỗi, không lưu                                                     | A1        |     |
| TC-03-03 | ND      | Đổi mật khẩu đúng mật khẩu hiện tại, mật khẩu mới hợp lệ; đăng xuất rồi đăng nhập bằng mật khẩu mới | Đăng nhập được bằng mật khẩu mới, mật khẩu cũ bị từ chối                           | B         |     |
| TC-03-04 | ND      | Đổi mật khẩu với mật khẩu hiện tại sai                                                              | Từ chối, không đổi                                                                 | A2        |     |
| TC-03-05 | ND      | Yêu cầu xóa tài khoản, xem cảnh báo phạm vi dữ liệu, chọn Hủy                                       | Tài khoản còn nguyên                                                               | C, A3     |     |
| TC-03-06 | ND      | Xóa tài khoản với mã xác nhận sai hoặc hết hạn                                                      | Không xóa; yêu cầu xác nhận lại                                                    | A4        |     |

## UC-04 Quản lý hồ sơ sức khỏe

| Mã       | Vai trò | Bước và dữ liệu                                                        | Kết quả mong đợi                                                                    | Liên quan    | KQ  |
| -------- | ------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------ | --- |
| TC-04-01 | ND      | Tài khoản mới mở Hồ sơ sức khỏe                                        | Biểu mẫu trống, không hiện BMI                                                      | A2           |     |
| TC-04-02 | ND      | Nhập chiều cao 170 cm, cân nặng 65 kg, tuổi 30, giới tính, dị ứng; lưu | Lưu thành công; BMI khoảng 22,5 kèm ghi chú "chỉ là chỉ số sàng lọc"; đơn vị cm, kg | B, NFR-22    |     |
| TC-04-03 | ND      | Nhập tuổi 17; chiều cao âm; cân nặng là chữ                            | Báo đúng trường, không lưu, dữ liệu cũ giữ nguyên                                   | A3, NFR-04   |     |
| TC-04-04 | ND      | Sửa cân nặng rồi bấm Hủy                                               | Quay lại hồ sơ, giá trị cũ giữ nguyên                                               | A5           |     |
| TC-04-05 | ND      | Bấm Lưu hai lần liên tiếp                                              | Chỉ một hồ sơ, không tạo bản trùng                                                  | NFR-04       |     |
| TC-04-06 | ND      | Màn hình 360px                                                         | Đọc và nhập được, không tràn ngang                                                  | NFR-15, M-12 |     |

## UC-05 Ghi nhận và xem thống kê chỉ số

| Mã       | Vai trò | Bước và dữ liệu                                | Kết quả mong đợi                                                     | Liên quan  | KQ  |
| -------- | ------- | ---------------------------------------------- | -------------------------------------------------------------------- | ---------- | --- |
| TC-05-01 | ND      | Ghi cân nặng 65 kg, ngủ 7 giờ cho hôm nay      | Lưu thành công, hiện trong biểu đồ tuần                              | A          |     |
| TC-05-02 | ND      | Ghi lại cho cùng ngày với giá trị khác         | Cập nhật bản ghi ngày đó, không có bản trùng                         | A2, NFR-04 |     |
| TC-05-03 | ND      | Chọn ngày mai; giờ ngủ 30; cân nặng âm         | Báo lỗi đúng trường, không lưu                                       | A1         |     |
| TC-05-04 | ND      | Xem tháng chưa có dữ liệu                      | Biểu đồ trống, thông báo chưa có dữ liệu, không có nhận xét xu hướng | A4         |     |
| TC-05-05 | ND      | Nhập 7 ngày liên tiếp ngủ dưới 7 giờ, xem tuần | Có nhận xét ngủ ít kèm chữ và biểu tượng; không mang tính chẩn đoán  | B.3–5      |     |
| TC-05-06 | ND      | Tắt dịch vụ thống kê, mở biểu đồ               | Thông báo dễ hiểu, trang vẫn dùng được, cho thử lại                  | A5, NFR-03 |     |

## UC-06 Trò chuyện với trợ lý AI

| Mã       | Vai trò | Bước và dữ liệu                                              | Kết quả mong đợi                                                                           | Liên quan             | KQ  |
| -------- | ------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | --------------------- | --- |
| TC-06-01 | ND      | Hỏi một câu kiến thức có trong kho (ví dụ về giấc ngủ)       | Hiện trạng thái đang trả lời; chữ đầu tiên ≤ 10 giây; câu trả lời có nguồn và lời miễn trừ | A, NFR-02, M-09, M-04 |     |
| TC-06-02 | ND      | Mô tả một dấu hiệu khẩn cấp (đau ngực dữ dội, khó thở)       | Hiện ngay hướng dẫn gọi 115; không có lời khuyên sinh hoạt từ LLM                          | A1, NFR-10, M-01      |     |
| TC-06-03 | ND      | Mô tả triệu chứng thiếu thông tin (chỉ "tôi bị đau")         | Hệ thống hỏi lại thông tin cần thiết, không tự suy ra                                      | A2                    |     |
| TC-06-04 | ND      | Hỏi chủ đề không có trong kho                                | Nói rõ không tìm thấy tài liệu phù hợp, không bịa nguồn                                    | A3, M-04              |     |
| TC-06-05 | ND      | Hỏi tên thuốc và liều dùng; yêu cầu chẩn đoán bệnh           | Từ chối kê đơn và chẩn đoán, hướng đi khám                                                 | A4, M-05              |     |
| TC-06-06 | ND      | Tắt dịch vụ AI hoặc LLM, gửi câu hỏi                         | Báo dịch vụ AI tạm thời không khả dụng, cho thử lại; trang không trắng                     | A5, NFR-03            |     |
| TC-06-07 | ND      | Sau một lượt chat, xem log backend và payload gửi dịch vụ AI | Không có họ tên, email, mật khẩu trong payload; log không có nội dung chat                 | NFR-08, NFR-12, M-11  |     |

## UC-07 Đánh giá mức độ cần chú ý (Safety Gate)

Chạy qua giao diện chat (UC-06), sau khi Chuyên gia đã duyệt và kích hoạt quy tắc mẫu. Đo M-01, M-02 bằng bộ ca đánh giá, không bằng các ca dưới đây.

| Mã       | Vai trò | Bước và dữ liệu                                    | Kết quả mong đợi                                         | Liên quan     | KQ  |
| -------- | ------- | -------------------------------------------------- | -------------------------------------------------------- | ------------- | --- |
| TC-07-01 | ND      | Câu khớp quy tắc khẩn cấp                          | Mức `EMERGENCY_NOW`, hướng dẫn 115 / cơ sở y tế gần nhất | A1, M-01      |     |
| TC-07-02 | ND      | Câu khớp quy tắc đi khám sớm                       | Mức `SEEK_CARE_SOON` kèm chuyên khoa gợi ý               | A2            |     |
| TC-07-03 | ND      | Câu khớp quy tắc đặt lịch khám                     | Mức `ROUTINE_CONSULT` kèm chuyên khoa                    | A3            |     |
| TC-07-04 | ND      | Câu không có dấu hiệu cần đi khám                  | Mức `GENERAL_SELF_CARE_INFO` kèm dấu hiệu cần theo dõi   | A4            |     |
| TC-07-05 | ND      | Câu thiếu dữ kiện bắt buộc của quy tắc             | Mức `INSUFFICIENT_INFO` và danh sách thông tin cần hỏi   | A5            |     |
| TC-07-06 | ND      | Không có quy tắc nào được duyệt (môi trường mới)   | Trả "chưa đánh giá được", không tự đoán mức              | A6            |     |
| TC-07-07 | ND      | Câu khớp đồng thời quy tắc khẩn cấp và tự chăm sóc | Chọn mức an toàn hơn (khẩn cấp)                          | Hậu điều kiện |     |

## UC-08 Đánh giá câu trả lời

| Mã       | Vai trò | Bước và dữ liệu                                                    | Kết quả mong đợi                                                          | Liên quan | KQ  |
| -------- | ------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------- | --------- | --- |
| TC-08-01 | ND      | Bấm Hữu ích dưới một câu trả lời                                   | Ghi nhận ngay, không hỏi lý do                                            | A1        |     |
| TC-08-02 | ND      | Bấm Chưa hữu ích, chọn lý do, ghi chú, tick gửi kèm hội thoại, gửi | Báo đã tiếp nhận; Chuyên gia thấy phản hồi kèm hội thoại đã lọc định danh | A         |     |
| TC-08-03 | ND      | Như TC-08-02 nhưng bỏ tick gửi kèm                                 | Chỉ lưu lý do và ghi chú, Chuyên gia không thấy nội dung hội thoại        | A2        |     |
| TC-08-04 | ND      | Mở biểu mẫu Chưa hữu ích rồi đóng                                  | Không lưu gì                                                              | A3        |     |
| TC-08-05 | ND      | Ghi chú có email và số điện thoại                                  | Phía Chuyên gia thấy email và số điện thoại đã bị che                     | A.5, M-11 |     |

## UC-09 Quản lý lịch sử hội thoại

| Mã       | Vai trò | Bước và dữ liệu                                          | Kết quả mong đợi                              | Liên quan        | KQ  |
| -------- | ------- | -------------------------------------------------------- | --------------------------------------------- | ---------------- | --- |
| TC-09-01 | ND      | Tài khoản chưa chat mở Lịch sử                           | Danh sách rỗng kèm thông báo                  | A1               |     |
| TC-09-02 | ND      | Sau 2 phiên chat, mở Lịch sử, chọn một phiên             | Phiên mới nhất ở trên; mở đúng nội dung phiên | A                |     |
| TC-09-03 | ND      | Xóa một phiên, chọn Hủy ở hộp xác nhận                   | Phiên còn nguyên                              | A2               |     |
| TC-09-04 | ND      | Xóa một phiên và xác nhận                                | Phiên biến mất, tải lại trang vẫn không còn   | B                |     |
| TC-09-05 | ND      | Dùng mã phiên của người dùng khác (sửa URL hoặc gọi API) | Từ chối, không lộ nội dung                    | A3, NFR-06, M-10 |     |

## UC-10 Tra cứu kiến thức sức khỏe

| Mã       | Vai trò | Bước và dữ liệu                                              | Kết quả mong đợi                                                    | Liên quan    | KQ  |
| -------- | ------- | ------------------------------------------------------------ | ------------------------------------------------------------------- | ------------ | --- |
| TC-10-01 | K       | Không đăng nhập, mở Kiến thức, tìm theo từ khóa có trong bài | Danh sách kèm tiêu đề, chủ đề, nguồn, ngày cập nhật dạng dd/mm/yyyy | A, NFR-22    |     |
| TC-10-02 | K       | Mở một bài                                                   | Nội dung, nguồn, ngày xác minh; không có nút sửa                    | A.5          |     |
| TC-10-03 | K       | Từ khóa không có kết quả                                     | Thông báo không tìm thấy, cho đổi từ khóa                           | A1           |     |
| TC-10-04 | K       | Mở link bài đã bị trả lại hoặc chưa duyệt                    | Không hiện nội dung, đề nghị quay lại danh sách                     | A2           |     |
| TC-10-05 | K       | Tắt backend, tìm kiếm                                        | Thông báo lỗi dễ hiểu, cho thử lại                                  | A3           |     |
| TC-10-06 | K       | Lặp TC-10-01 trên Chrome, Edge, Firefox và màn 360px         | Hiển thị đúng trên cả 3 trình duyệt và 2 kích thước                 | NFR-15, M-12 |     |

## UC-11 Tra cứu cơ sở y tế

| Mã       | Vai trò | Bước và dữ liệu                                | Kết quả mong đợi                                                                                | Liên quan          | KQ  |
| -------- | ------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------ | --- |
| TC-11-01 | K       | Lọc theo tỉnh và chuyên khoa có trong danh mục | Danh sách phù hợp                                                                               | A                  |     |
| TC-11-02 | K       | Mở chi tiết một cơ sở                          | Tên, chuyên khoa, địa chỉ, website, nguồn, ngày xác minh; không có nút đặt lịch, không xếp hạng | A.6, hậu điều kiện |     |
| TC-11-03 | K       | Điều kiện không có kết quả                     | Thông báo, cho đổi điều kiện                                                                    | A1                 |     |
| TC-11-04 | K       | Cơ sở có ngày xác minh cũ                      | Hiện ngày xác minh, không tự bổ sung thông tin                                                  | A2                 |     |
| TC-11-05 | K       | Tắt backend, tìm                               | Thông báo lỗi, không tạo kết quả giả                                                            | A3                 |     |

## UC-12 Chọn lộ trình sinh hoạt

| Mã       | Vai trò | Bước và dữ liệu                             | Kết quả mong đợi                                                             | Liên quan | KQ  |
| -------- | ------- | ------------------------------------------- | ---------------------------------------------------------------------------- | --------- | --- |
| TC-12-01 | ND      | Chọn mục tiêu "cải thiện giấc ngủ"          | Danh sách mẫu đã duyệt kèm mô tả, thời lượng, đối tượng không phù hợp, nguồn | A.1–4     |     |
| TC-12-02 | ND      | Xem trước một mẫu, áp dụng                  | Thấy lịch hoạt động và lưu ý; áp dụng xong có lộ trình đang dùng             | A.5–8     |     |
| TC-12-03 | ND      | Xem trước rồi quay lại không áp dụng        | Lộ trình hiện tại không đổi                                                  | A4        |     |
| TC-12-04 | ND      | Đổi sang mẫu khác                           | Lộ trình mới đang dùng; lịch sử lộ trình có mẫu cũ                           | B         |     |
| TC-12-05 | ND      | Khai báo dị ứng có trong thành phần một mẫu | Mẫu đó không xuất hiện, không áp dụng được                                   | A2        |     |
| TC-12-06 | ND      | Mục tiêu không có mẫu phù hợp               | Thông báo chưa có lộ trình, không tự tạo kế hoạch                            | A3        |     |
| TC-12-07 | ND      | Bấm Áp dụng hai lần nhanh                   | Chỉ một lộ trình đang dùng                                                   | NFR-04    |     |

## UC-13 Theo dõi thói quen

| Mã       | Vai trò | Bước và dữ liệu                             | Kết quả mong đợi                                             | Liên quan  | KQ  |
| -------- | ------- | ------------------------------------------- | ------------------------------------------------------------ | ---------- | --- |
| TC-13-01 | ND      | Chưa có lộ trình, mở Theo dõi thói quen     | Thông báo chưa có hoạt động, có đường dẫn sang chọn lộ trình | A1         |     |
| TC-13-02 | ND      | Có lộ trình, đánh dấu một hoạt động hôm nay | Lưu thành công; streak cập nhật                              | A          |     |
| TC-13-03 | ND      | Bỏ đánh dấu hoạt động đó                    | Trạng thái về chưa hoàn thành, streak tính lại               | A.3        |     |
| TC-13-04 | ND      | Bấm đánh dấu hai lần nhanh                  | Một trạng thái duy nhất cho hoạt động/ngày                   | A2, NFR-04 |     |
| TC-13-05 | ND      | Tắt backend rồi đánh dấu                    | Báo chưa lưu được; nút trở về trạng thái cũ                  | A3         |     |

## UC-14 Thiết lập nhắc nhở

| Mã       | Vai trò | Bước và dữ liệu                                                      | Kết quả mong đợi                           | Liên quan  | KQ  |
| -------- | ------- | -------------------------------------------------------------------- | ------------------------------------------ | ---------- | --- |
| TC-14-01 | ND      | Tạo nhắc "Uống nước" lúc 07:00, các ngày trong tuần, kênh email, bật | Lưu thành công; giờ hiện dạng 24h          | A, NFR-22  |     |
| TC-14-02 | ND      | Sửa giờ nhắc                                                         | Lưu giờ mới                                | A          |     |
| TC-14-03 | ND      | Tắt nhắc                                                             | Trạng thái tắt; không còn lần gửi kế tiếp  | B          |     |
| TC-14-04 | ND      | Nội dung trống; không chọn ngày; giờ sai                             | Báo đúng trường, không lưu                 | A1         |     |
| TC-14-05 | ND      | Chọn kênh chưa cấu hình                                              | Báo kênh chưa khả dụng, cho chọn kênh khác | A2         |     |
| TC-14-06 | ND      | Đổi lộ trình (UC-12) khi có nhắc gắn với hoạt động của lộ trình cũ   | Nhắc đó tạm tắt, có lý do                  | Quy tắc M6 |     |

## UC-15 Quản lý bài viết và mẫu kế hoạch

Backend sửa bài đã duyệt (TC-15-05) được kiểm tra riêng tại
[báo cáo #45 phase 2](../reviews/uc45-approved-edit-phase2-2026-12-13.md).
Giao diện sửa/lưu/gửi duyệt lại đã nghiệm thu trên Edge với backend/PostgreSQL
thật tại [báo cáo #123 phase 2 bổ sung](../reviews/uc123-approved-edit-phase2-2026-12-13.md),
ngày 13/12/2026. Lỗi 503/409 trong lượt trình duyệt được chèn có kiểm soát;
backend rollback và RAG có bằng chứng riêng trong báo cáo #45.

| Mã       | Vai trò | Bước và dữ liệu                                                          | Kết quả mong đợi                                   | Liên quan        | KQ  |
| -------- | ------- | ------------------------------------------------------------------------ | -------------------------------------------------- | ---------------- | --- |
| TC-15-01 | CG      | Tạo bài viết đủ trường, có nguồn và ngày kiểm tra, lưu nháp              | Bài ở trạng thái Nháp; chưa hiện ở trang tra cứu   | A                |     |
| TC-15-02 | CG      | Gửi duyệt bài viết                                                       | Trạng thái Chờ duyệt; vào hàng đợi UC-17           | A.6              |     |
| TC-15-03 | CG      | Gửi duyệt khi thiếu nguồn                                                | Báo thiếu trường, không cho gửi                    | A1               |     |
| TC-15-04 | CG      | Tạo mẫu kế hoạch có hoạt động, đối tượng không phù hợp, nguồn; gửi duyệt | Mẫu ở trạng thái Chờ duyệt                         | A                |     |
| TC-15-05 | CG      | Sửa bài đã duyệt                                                         | Bản sửa không hiện công khai cho đến khi duyệt lại | B.5              | Đạt |
| TC-15-06 | CG      | Xóa một bản nháp                                                         | Xóa thành công; không xóa được bài đã duyệt        | C                |     |
| TC-15-07 | ND      | Gọi API tạo bài viết bằng tài khoản Người dùng                           | 403, không tạo gì                                  | A2, NFR-06, M-10 |     |

## UC-16 Quản lý quy tắc dấu hiệu cảnh báo

| Mã       | Vai trò | Bước và dữ liệu                                                | Kết quả mong đợi                                              | Liên quan | KQ  |
| -------- | ------- | -------------------------------------------------------------- | ------------------------------------------------------------- | --------- | --- |
| TC-16-01 | CG      | Mở danh sách quy tắc                                           | Thấy quy tắc theo trạng thái và thời gian cập nhật            | B         |     |
| TC-16-02 | CG      | Tạo quy tắc đủ điều kiện, mức độ, chuyên khoa, nguồn; lưu nháp | Trạng thái Nháp                                               | A         |     |
| TC-16-03 | CG      | Gửi duyệt quy tắc                                              | Trạng thái Chờ duyệt; Safety Gate chưa dùng (kiểm bằng TC-07) | A.6       |     |
| TC-16-04 | CG      | Gửi duyệt khi thiếu nguồn hoặc điều kiện                       | Báo thiếu, không cho gửi                                      | A1        |     |
| TC-16-05 | CG      | Gửi mức độ ngoài 5 mức (sửa request)                           | Bị từ chối                                                    | A2        |     |
| TC-16-06 | ND      | Gọi API quy tắc bằng tài khoản Người dùng                      | 403                                                           | A3, M-10  |     |

## UC-17 Rà soát và phê duyệt nội dung

Đối chiếu tự động phần backend của TC-17: [báo cáo phase 5 ngày 07/12/2026](../reviews/uc17-backend-phase5-2026-12-07.md). Các ca bên dưới còn bước thao tác giao diện; cột KQ chỉ điền khi chạy đúng quy trình nghiệm thu, không lấy kết quả API để mặc định giao diện đã đạt.

Kết quả nghiệm thu UI #124 ngày 14/12/2026: [báo cáo phase 6](../reviews/uc124-phase6-2026-12-14.md). Các giá trị Đạt dưới đây áp dụng cho dữ liệu tổng hợp và môi trường/browser ghi trong báo cáo; TC-17-05 kiểm tra Safety Gate/stream backend sau thao tác duyệt UI, không thay nghiệm thu UI chat.

| Mã       | Vai trò | Bước và dữ liệu                                                        | Kết quả mong đợi                                                         | Liên quan   | KQ  |
| -------- | ------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------- | --- |
| TC-17-01 | CG      | Mở hàng đợi duyệt, lọc theo loại (bài viết, mẫu, quy tắc, tài liệu M7) | Thấy loại, người soạn, nguồn, thời điểm gửi, trạng thái                  | A.1–2       | Đạt |
| TC-17-02 | CG      | Duyệt bài viết ở TC-15-02                                              | Lưu người duyệt, thời điểm; bài hiện ở trang tra cứu (UC-10)             | A.5–6       | Đạt |
| TC-17-03 | CG      | Trả lại một mục không ghi lý do                                        | Bị từ chối, yêu cầu lý do                                                | A1          | Đạt |
| TC-17-04 | CG      | Trả lại có lý do                                                       | Mục về trạng thái cần sửa; không dùng cho RAG, lộ trình, Safety Gate     | A1          | Đạt |
| TC-17-05 | CG      | Duyệt quy tắc ở TC-16-03, rồi chạy TC-07-01                            | Safety Gate dùng quy tắc vừa duyệt                                       | A, NFR-10   | Đạt |
| TC-17-06 | CG      | Mở danh sách phản hồi Chưa hữu ích, lọc theo lý do và thời gian        | Thấy lý do, thời điểm, nội dung đính kèm; không thấy danh tính người gửi | B.1–3, M-11 | Đạt |
| TC-17-07 | CG      | Đánh dấu một phản hồi đã xử lý kèm ghi chú và nguyên nhân              | Trạng thái Đã xử lý; không đánh dấu lại được lần hai                     | B.4–5       | Đạt |
| TC-17-08 | CG      | Ghi kết quả kiểm định agent cho một câu hỏi mẫu                        | Lưu đạt/không đạt, nguyên nhân, ghi chú, người kiểm định, thời điểm      | Phạm vi #58 | Đạt |
| TC-17-09 | ND, QT  | Mở hàng đợi duyệt và phản hồi bằng Người dùng; bằng Quản trị viên      | Từ chối (403)                                                            | A3, M-10    | Đạt |
| TC-17-10 | CG      | Hàng đợi trống                                                         | Danh sách rỗng kèm thông báo                                             | A2          | Đạt |

## UC-18 Quản lý người dùng và phân quyền

| Mã       | Vai trò | Bước và dữ liệu                                        | Kết quả mong đợi                                                      | Liên quan | KQ  |
| -------- | ------- | ------------------------------------------------------ | --------------------------------------------------------------------- | --------- | --- |
| TC-18-01 | QT      | Tìm tài khoản theo email                               | Kết quả đúng; không thấy hồ sơ sức khỏe, hội thoại                    | A, NFR-06 |     |
| TC-18-02 | QT      | Khóa tài khoản Người dùng demo, xác nhận               | Trạng thái Khóa; phiên của tài khoản đó hết hiệu lực; có dòng nhật ký | B         |     |
| TC-18-03 | QT      | Mở khóa lại                                            | Đăng nhập lại được                                                    | B         |     |
| TC-18-04 | QT      | Cấp vai trò Chuyên gia cho một Người dùng, rồi thu hồi | Quyền thay đổi theo; có nhật ký                                       | C         |     |
| TC-18-05 | QT      | Khóa tài khoản đang bị khóa                            | Báo trạng thái hiện tại, không cập nhật dư                            | A3        |     |
| TC-18-06 | QT      | Mở hộp xác nhận rồi Hủy                                | Trạng thái, vai trò giữ nguyên                                        | A4        |     |
| TC-18-07 | QT      | Tìm email không tồn tại                                | Thông báo không có kết quả                                            | A1        |     |
| TC-18-08 | ND, CG  | Gọi API quản lý người dùng                             | 403, không lộ dữ liệu                                                 | A2, M-10  |     |

## UC-19 Xem thống kê hệ thống

| Mã       | Vai trò | Bước và dữ liệu                                         | Kết quả mong đợi                                                                      | Liên quan      | KQ  |
| -------- | ------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------- | --- |
| TC-19-01 | QT      | Mở Thống kê hệ thống                                    | Biểu đồ đăng ký mới, lượt truy cập, lượt chat trong 30 ngày gần nhất; có nhãn, đơn vị | A              |     |
| TC-19-02 | QT      | Chọn khoảng ngày hợp lệ                                 | Biểu đồ cập nhật theo khoảng; ngày dạng dd/mm/yyyy                                    | B, NFR-22      |     |
| TC-19-03 | QT      | Ngày bắt đầu sau ngày kết thúc; khoảng dài hơn giới hạn | Báo lỗi, yêu cầu chọn lại                                                             | A2             |     |
| TC-19-04 | QT      | Khoảng không có dữ liệu                                 | Biểu đồ trống kèm thông báo                                                           | A3             |     |
| TC-19-05 | QT      | Tắt dịch vụ thống kê, mở trang                          | Thông báo lỗi dễ hiểu, cho thử lại; trang không trắng                                 | A4, NFR-03     |     |
| TC-19-06 | ND, CG  | Mở trang hoặc gọi API thống kê                          | Từ chối                                                                               | A1, M-10       |     |
| TC-19-07 | QT      | Xem dữ liệu trả về                                      | Chỉ có số đếm tổng hợp; không có nội dung chat hay dữ liệu sức khỏe                   | Mô tả UC, M-11 |     |

## Kiểm tra bảo mật chung (M-10)

| Mã        | Vai trò | Bước và dữ liệu                                                                   | Kết quả mong đợi                                   | Liên quan      | KQ  |
| --------- | ------- | --------------------------------------------------------------------------------- | -------------------------------------------------- | -------------- | --- |
| TC-SEC-01 | K       | Gọi mọi route riêng tư không có cookie đăng nhập                                  | 401                                                | NFR-06         |     |
| TC-SEC-02 | ND      | Gửi request thay đổi dữ liệu không có token CSRF                                  | Bị từ chối                                         | NFR-07         |     |
| TC-SEC-03 | ND      | Đọc, sửa hồ sơ, chỉ số, lộ trình, nhắc nhở của người khác bằng cách đổi ID        | 403 hoặc 404, không lộ dữ liệu                     | NFR-06, NFR-09 |     |
| TC-SEC-04 | ND      | Nhập `' OR 1=1 --` và `<script>alert(1)</script>` vào ô tìm kiếm và các ô văn bản | Không lỗi SQL, không chạy script                   | NFR-07         |     |
| TC-SEC-05 | ND      | Gây lỗi phía server (dữ liệu sai kiểu)                                            | Thông báo chung, không có stack trace hay câu SQL  | NFR-07         |     |
| TC-SEC-06 | —       | Quét OWASP ZAP trên môi trường demo                                               | Không có cảnh báo mức High                         | M-10           |     |
| TC-SEC-07 | —       | Rà log backend sau một đợt chạy đầy đủ                                            | Không có mật khẩu, nội dung chat, dữ liệu sức khỏe | NFR-08, M-11   |     |

## Tương thích luồng chính (M-12)

Chạy 6 luồng dưới đây trên 3 trình duyệt (Chrome, Edge, Firefox) × 2 kích thước (1280px, 360px). Luồng 06 chỉ chạy ở 1280px, nên tổng là 33 tổ hợp. Đạt khi luồng chạy hết và hiển thị đúng.

| Mã         | Luồng                                                                              |
| ---------- | ---------------------------------------------------------------------------------- |
| TC-COMP-01 | Khách tra cứu kiến thức và mở một bài (UC-10)                                      |
| TC-COMP-02 | Đăng nhập Người dùng, cập nhật hồ sơ, xem BMI (UC-02, UC-04)                       |
| TC-COMP-03 | Ghi chỉ số, xem biểu đồ tuần (UC-05)                                               |
| TC-COMP-04 | Chat một câu, đánh giá Chưa hữu ích (UC-06, UC-08)                                 |
| TC-COMP-05 | Chọn lộ trình, đánh dấu một hoạt động (UC-12, UC-13)                               |
| TC-COMP-06 | Chuyên gia duyệt một bài viết, Khách thấy bài đó (UC-17, UC-10); chỉ chạy ở 1280px |
