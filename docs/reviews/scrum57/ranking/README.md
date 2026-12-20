# SCRUM-57 · Đánh giá xếp hạng truy xuất M-03

Ngày 19/12/2026, nhánh #67 trên 0ea25188, PostgreSQL cục bộ của cụm demo ở chế độ chỉ đọc, Java 21. Mục tiêu là đưa ít nhất một tài liệu liên quan vào năm đoạn đầu. Mỗi câu có một URL đối chiếu đã chọn trước. Một bài khác cùng chủ đề vẫn có thể phù hợp. Phép đo dưới đây không kiểm kê mọi tài liệu liên quan.

## Công thức đã chọn

Giữ nguyên điều kiện duyệt, ngưỡng số từ, từ đệm và chỉ mục. Trước đây hệ thống ưu tiên số từ khớp rồi mới xét điểm tìm kiếm toàn văn. [JdbcKnowledgeRetriever](../../../../backend/src/main/knowledge/JdbcKnowledgeRetriever.java) hiện xử lý theo hai bước.

1. Tính `điểm = 0,55 × R + 0,45 × C²`. R là `ts_rank_cd(search, any_term, 32)`, tương đương r/(1+r) với r là điểm gốc. C là số từ riêng biệt khớp chia cho số từ riêng biệt còn lại trong truy vấn sau khi bỏ từ đệm. Hai thành phần cùng nằm trong khoảng 0 đến 1. Bình phương C giúp phân biệt những đoạn gần khớp đủ từ. Nếu bằng điểm, ưu tiên số từ khớp rồi UUID tăng dần. Điểm dựa trên từ trong tiêu đề đoạn và nội dung, chưa đo tương đồng ngữ nghĩa.
2. Trong 10 đoạn hợp lệ đầu tiên, ưu tiên hai đoạn đầu mỗi URL. Giữ thứ tự điểm trong cả nhóm ưu tiên lẫn nhóm còn lại. Dùng các đoạn đã lùi xuống để điền chỗ trống nếu thiếu nguồn. Các vị trí sau đoạn thứ 10 giữ nguyên. Cấu hình chat mặc định lấy tối đa 5 đoạn.

## Kết quả trên 40 câu

| Cách xếp | URL đối chiếu trong 5 đoạn đầu | Đứng đầu | MRR toàn danh sách | Tổng số URL riêng biệt trong top 5, tính riêng từng câu |
|---|---:|---:|---:|---:|
| Số từ khớp trước | 39/40 | 34/40 | 0,8994 | 130 |
| Chỉ cộng trọng số | 39/40 | 37/40 | 0,9542 | 125 |
| Trọng số và ưu tiên hai đoạn mỗi URL | 40/40 | 37/40 | 0,9563 | 145 |

Lấy vị trí đầu tiên của một đoạn có URL khớp chính xác. MRR là trung bình nghịch đảo vị trí đó trên toàn danh sách, kể cả vị trí ngoài top 5. [Bảng từng câu](ranks.csv) ghi K01, K03, K09, K35, K38 và K40 cải thiện, 34 câu còn lại giữ hạng. [Danh sách đầu ra](top5.csv) có 193 đoạn vì một số câu có ít hơn năm kết quả hợp lệ.

| Kịch bản | Mong đợi | Quan sát | Trạng thái |
|---|---|---|---|
| K40 hỏi về đái tháo đường tuýp 2 | Nguồn chuyên về đái tháo đường xuất hiện trong top 5 | [Bài WHO từ 2 lên 1, NHS từ 7 lên 4, bài dinh dưỡng từ 1 xuống 6](k40.csv). Năm đoạn đầu đến từ ba URL về đái tháo đường | Đạt |
| K29 hỏi về sức khỏe bà mẹ | URL đối chiếu vẫn trong top 5 | Độ phủ tuyến tính ở tỷ lệ 60/40 đẩy bài xuống thứ 3. Công thức đã chọn giữ vị trí đầu | Đạt |
| Đoạn tập trung vào chủ đề cạnh tranh với đoạn khớp thêm một từ | Điểm nội dung có thể bù cho từ phụ | Kiểm thử mới thất bại với SQL cũ và đạt sau sửa | Đạt |
| Ba đoạn mạnh cùng URL và một đoạn khác nguồn | Nguồn khác được ưu tiên sau hai đoạn, vẫn lấy đủ khi ít nguồn | [Kiểm thử](../../../../tests/backend/java/knowledge/JdbcKnowledgeRetrieverTest.java) yêu cầu 3 rồi 5 kết quả. Trước sửa, đoạn thứ ba cùng URL lấn nguồn còn lại | Đạt sau khi ưu tiên nguồn khác |

## Cách thử và giới hạn

- Dùng [40 câu](cases.csv) trên cùng kho demo. Chạy SQL cũ và mới với giới hạn 200, bổ sung cột điểm và mã câu để kiểm tra vị trí ngoài top 5. Mọi câu trả về dưới 200 đoạn. Tập mã đoạn và các thành phần điểm giống nhau giữa hai lượt. Phát lại các ứng viên qua hàm Java sắp xếp nguồn và kiểm tra thứ tự theo mã đoạn. Phép thử này tách riêng việc xếp hạng, giả định các ứng viên trong kho thử qua bước kiểm tra trường dữ liệu.
- [Bảng so sánh 72 cấu hình](weights.csv) dùng lại điểm của từng ứng viên với hai số mũ độ phủ, chín trọng số và bốn giới hạn ưu tiên. Giá trị 10 tương đương không giới hạn trong cửa sổ 10 đoạn. Khi ưu tiên hai đoạn mỗi URL, cả chín trọng số đã thử với C² đều tìm được 40/40 URL trong top 5. Chọn 55/45 vì MRR cao nhất trong nhóm này. Hai đoạn giúp giữ thêm ngữ cảnh của cùng bài và vẫn dành chỗ cho nguồn khác.
- Đây là kết quả trên bộ đã dùng để chọn trọng số. Cần tập câu hỏi độc lập và nhãn cho nhiều tài liệu hợp lệ để xác nhận khả năng khái quát. Chưa chạy lại mô hình sinh hoặc kiểm định từng nhận định. Không thay số liệu danh sách nguồn hiển thị của bản 05 bằng kết quả này.

## Kiểm thử backend

Chạy Maven 3.9.9 bằng JDK 21 trên Windows, lệnh `mvn -o -f backend/pom.xml verify`. Kết quả 669 ca, 0 thất bại, 0 lỗi, 0 bỏ qua, gồm 15 ca JdbcKnowledgeRetrieverTest và 11 ca ChunkRagIntegrationTest. Surefire báo JVM thử nghiệm chưa thoát sau 30 giây khi kết thúc. Maven vẫn trả BUILD SUCCESS và tạo được JAR. Đây là lượt kiểm tra nhánh #67, không cộng với số liệu bản tích hợp V028.
