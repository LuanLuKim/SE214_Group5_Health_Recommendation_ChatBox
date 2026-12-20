# Kiểm thử hồ sơ, chỉ số và thống kê

Ngày 19/12/2026, [#295](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/295), [SCRUM-133](https://kimluanlu95.atlassian.net/browse/SCRUM-133). Bản 6aa20dc kèm một ca kiểm tra quyền chuyên gia mới. Không đổi mã ứng dụng.

Web đạt 63/63, Java đạt 54/54, Django đạt 30/30. Các số này đếm kiểm thử tự động, tách riêng với các ca dưới đây. Edge 159 trên Windows dùng phiên đăng nhập và API giả lập với dữ liệu mẫu. Spring Boot dùng MockMvc, PostgreSQL nhúng và giả lập dịch vụ thống kê. Django chạy độc lập. Chưa kiểm tra toàn bộ chuỗi từ trình duyệt đến cơ sở dữ liệu trong cùng một phiên.

| Ca | Thao tác | Mong đợi | Thực tế | Kết quả |
|---|---|---|---|---|
| 04-01 | Mở hồ sơ mới | Trống, chưa có BMI | Ô chiều cao trống, API trả hồ sơ chưa có BMI | Đạt |
| 04-02 | Lưu 170 cm, 65 kg, 30 tuổi, dị ứng đậu phộng | BMI 22,5 và ghi chú | Hiện 22,5 kg/m² và lưu ý tham khảo | Đạt |
| 04-03 | Nhập tuổi 17, thử sai kiểu và ngoài giới hạn ở API | Báo lỗi, giữ dữ liệu cũ | Web chặn trước khi gửi, API từ chối dữ liệu sai | Đạt |
| 04-04 | Đổi 65 thành 68 kg rồi hủy | Giữ 65 kg | Vẫn 65 kg, không gửi thêm yêu cầu lưu | Đạt |
| 04-05 | Gửi lưu hai lần qua API | Một hồ sơ | Không trùng, giữ giờ ngủ | Đạt |
| 04-06 | Nhập và lưu ở 360 px | Không tràn ngang | Chiều rộng tài liệu 360 px | Đạt |
| 05-01 | Ghi 65 kg, ngủ 7 giờ | Có biểu đồ tuần | Hiện cả hai biểu đồ | Đạt |
| 05-02 | Ghi lại cùng ngày qua API | Một bản ghi | Cập nhật và giữ chỉ số không gửi lại | Đạt |
| 05-03 | Nhập 30 giờ ngủ, thử ngày tương lai và giá trị ngoài miền ở API | Không lưu | Báo lỗi trường, dữ liệu cũ giữ nguyên | Đạt |
| 05-04 | Chọn tháng trống | Không có nhận xét | Hiện trạng thái trống | Đạt |
| 05-05 | Nạp bảy đêm ngủ 6 giờ | Có biểu tượng và nhận xét | Hiện cảnh báo mẫu. Django kiểm tra riêng ngưỡng 4 và 5 đêm | Đạt |
| 05-06 | Giả lập mất nhận xét rồi bấm thử lại | Giữ biểu đồ, cho tải lại | Biểu đồ còn, lỗi biến mất sau khi tải lại | Đạt |
| 19-01 | Quản trị mở thống kê | Ba chỉ số trong 30 ngày | Hiện đăng ký, truy cập và chat | Đạt |
| 19-02 | Chọn khoảng ba ngày | Ngày/tháng/năm nhất quán | Kết quả đúng kỳ. Ô chọn ngày trên Edge hiện 12/17/2026, dòng kết quả hiện 17/12/2026 | Chưa đạt về định dạng trên máy thử |
| 19-03 | Đảo ngày, thử khoảng quá dài ở API | Từ chối | Web báo sai thứ tự, API từ chối cả hai | Đạt |
| 19-04 | Chọn khoảng không sự kiện | Có thông báo | Hiện ba tổng bằng 0 và thông báo không có dữ liệu | Đạt |
| 19-05 | Ngắt yêu cầu thống kê, thử lại | Có thể phục hồi | Bấm thử lại, báo cáo hiện lại | Đạt |
| 19-06 | Gọi API khi chưa đăng nhập, với USER và CONTENT_EXPERT | Chặn cả ba | HTTP 401, 403, 403. Không gọi dịch vụ thống kê | Đạt |
| 19-07 | Kiểm tra dữ liệu thống kê | Chỉ ngày và số đếm khi chuyển sang dịch vụ | Không gửi nội dung chat hoặc hồ sơ | Đạt |

## Ảnh đối chiếu

Mở ảnh theo chiều rộng cửa sổ. Để kiểm tra lại 19-02, vào Thống kê hệ thống, chọn khoảng ngày có ngày lớn hơn 12 và so sánh ô nhập với dòng kết quả. Kiểm tra thêm thiết lập vùng của trình duyệt trước khi kết luận nguyên nhân.

| Nội dung | Máy tính | Màn hình hẹp |
|---|---|---|
| Tuổi không hợp lệ | [1366 px](tuoi-1366.png) | [360 px](tuoi-360.png) |
| Hồ sơ sau khi lưu | [1366 px](hoso-1366.png) | [360 px](hoso-360.png) |
| Cân nặng và giấc ngủ | [1366 px](chiso-1366.png) | [360 px](chiso-360.png) |
| Tháng trống | [1366 px](trong-1366.png) | [360 px](trong-360.png) |
| Cảnh báo ngủ ít | [1366 px](ngu-1366.png) | [360 px](ngu-360.png) |
| Thiếu nhận xét | [1366 px](loi-1366.png) | [360 px](loi-360.png) |
| Thống kê quản trị | [1366 px](thongke-1366.png) | [360 px](thongke-360.png) |
| Đảo ngày | [1366 px](ngay-1366.png) | [360 px](ngay-360.png) |
| Khoảng không có sự kiện và định dạng ngày | [1366 px](khongdata-1366.png) | [360 px](khongdata-360.png) |
| Lỗi kết nối | [1366 px](ketnoi-1366.png) | [360 px](ketnoi-360.png) |

## Chạy lại

Dùng Node 24, Java 21, Maven 3.9 và Django 5.2.1. Chạy ở gốc repo sau khi cài các phụ thuộc. PostgreSQL nhúng cần tài khoản thường.

```sh
node --import tsx --test tests/apps/web/profile.test.ts tests/apps/web/metrics.test.ts tests/apps/web/statistics.test.ts
mvn -f backend/pom.xml "-Dtest=BmiCalculatorTest,HealthMetricsApiTest,HealthMetricsServiceTest,HealthProfileApiTest,SystemStatisticsApiTest,UsageEventFilterTest" test
cd services/stats
python manage.py test ../../tests/services/stats
```
