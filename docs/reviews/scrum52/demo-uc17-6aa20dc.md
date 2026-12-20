# Kết quả duyệt kỹ thuật UC-17 trên demo ngày 18/12/2026

**31 quy tắc đã bật, 7 trả lại, 0 còn chờ trong đợt 38 mục.** [Bảng sự kiện](uc17-decisions-6aa20dc.csv) ghi ID đối tượng, phiên bản, ID sự kiện, thời điểm, quyết định, lý do và bằng chứng. [Kết quả sau khi duyệt](uc17-after-6aa20dc.csv) ghi dữ kiện gửi tới API và số thứ tự quy tắc khớp.

Codex thực hiện kiểm tra tự động theo ủy quyền của nhóm bằng tài khoản thử nghiệm có quyền duyệt trong **se214demo cục bộ**. Đây là quyết định cho bài tập tích hợp. Chưa có thẩm định lâm sàng độc lập. Không quy kết các quyết định cho tài khoản GitHub cá nhân. Không dùng bộ này để phát hành y tế.

## Điều kiện và kiểm tra trước khi ghi

- Backend và AI từ [main 6aa20dc](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/commit/6aa20dc46ce46a8f409454dd20233e5fb4a1be37) sau [#272](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/272) và [#273](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/273), PostgreSQL V027. [Biên bản trước khi bật](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/2c1b0fcf858ff5a3c1190d1d8c3d65ccdeed5408/docs/reviews/scrum176/demo-6aa20dc.md) ghi nhận ba lượt chat có nguồn nhưng Safety Gate chưa khả dụng.
- Khớp 38 mục với [danh mục](../../safety/quy_tac_canh_bao.json) trên bảy trường. Kiểm tra lại 26 URL gốc và phạm vi từng mục. Đối chiếu mục 30 với [NIDDK về xuất huyết tiêu hóa](https://www.niddk.nih.gov/health-information/digestive-diseases/gastrointestinal-bleeding/symptoms-causes) để bổ sung căn cứ cho tổ hợp dấu hiệu.
- 90/90 [ca gốc](rules-01-12-review-2026-12-12.json) và 123/123 [ca theo từng quy tắc](uc17-cases-2026-12-18.csv) khớp kỳ vọng trên bản sao. Java và Python cho cùng tập mã. [Chạy gộp 38 đề xuất trong bộ nhớ](uc17-joint-6aa20dc.csv) gồm 123 câu trên và 12 câu bổ sung. Cột matches là số thứ tự đề xuất trong bản xem trước. Không đồng nhất kết quả này với tập đã bật.
- Kiểm tra lại ID, version và nội dung trước từng POST. Server cấp actor và mã sự kiện. Khi gặp HTTP 429 sau mục 26, chờ hết cửa sổ giới hạn, đối chiếu 26 sự kiện rồi tiếp tục 12 mục chưa ghi. PostgreSQL có đúng 38 sự kiện RULE cho 38 đối tượng và phiên bản khác nhau. Cả 31 mục APPROVED có cờ active và thời điểm xác minh nguồn do UC-17 tự ghi. Bảy mục RETURNED không bật và không có thời điểm xác minh. Bốn mục giả lập khác nằm ngoài đợt này và giữ nguyên.

## Bảy mục cần sửa trước khi gửi lại

| Mục | Ca thử và vấn đề | Điều cần kiểm tra khi sửa |
| --- | --- | --- |
| 02 | “Ngã quỵ, vẫn tỉnh táo, không thở bình thường” vẫn khớp. [Nguồn CPR](https://www.sja.org.uk/first-aid-advice/cpr/) phân biệt khả năng đáp ứng. | Tách dữ kiện ngã quỵ và mất đáp ứng hoặc chọn nguồn phù hợp hơn. Đối chiếu cả hai trạng thái. |
| 26 | Cụm “bỏng mặt” sau hít khói kèm khàn tiếng thiếu mã facial_burn. “Bỏng vùng mặt” nhận đúng. | Bổ sung từ đồng nghĩa và căn cứ cụ thể hơn [trang ngộ độc](https://www.nhs.uk/conditions/poisoning/). |
| 27 | Mã nhiệt độ chưa phân biệt mức rất cao trong [nguồn NHS](https://www.nhs.uk/conditions/heat-exhaustion-heatstroke/). | Làm rõ phạm vi kết hợp với lú lẫn và thử biên nhiệt độ. |
| 31 | Cùng kết quả cho hai câu sốt kéo dài ở trẻ hai tháng tuổi và người 30 tuổi. | Kiểm tra riêng tuổi, nhiệt độ, thời lượng và dữ kiện thiếu theo [nguồn về sốt](https://medlineplus.gov/ency/article/003090.htm). |
| 32 | Câu về vết thương sau phẫu thuật khớp quy tắc dựa trên [vết cắt và trầy xước](https://www.nhs.uk/conditions/cuts-and-grazes/). | Thu hẹp điều kiện hoặc bổ sung căn cứ cho phạm vi rộng hơn. |
| 37 | “Tôi thấy không khỏe từ hôm qua” vẫn thiếu onset. | Chỉ hỏi những dữ kiện chưa có. So sánh với câu bỏ mốc thời gian. |
| 38 | “Tôi bị đau từ sáng nay” vẫn thiếu onset. | Kiểm tra cả mốc thời gian, vị trí và mức độ qua nhiều lượt. |

## Kiểm tra trên dịch vụ sau khi duyệt

Hàng chờ UC-17 lọc RULE trả về tổng 0. Đọc lại trạng thái của 38 ID và gọi `POST /api/v1/safety/evaluate` với 38 bộ dữ kiện mục tiêu. **38/38 kết quả khớp tập đã bật**, gồm 27 EMERGENCY_NOW, 2 ROUTINE_CONSULT, 2 GENERAL_SELF_CARE_INFO và 7 UNAVAILABLE. Kết quả UNAVAILABLE không cho biết người dùng an toàn. Tập đã bật chưa bao phủ SEEK_CARE_SOON và hai quy tắc hỏi lại.

| Edge, phiên mới cho mỗi câu tổng hợp | Mục khớp | Kết thúc SSE |
| --- | --- | --- |
| Tôi đau ngực và khó thở. | 14 | EMERGENCY_HANDLED |
| Tôi đau ngực và khó thở. Tôi nói nhầm, tôi không bị đau ngực. | Không có | COMPLETED, Safety Gate UNAVAILABLE |
| Tôi đột ngột nói khó. | 07 | EMERGENCY_HANDLED |

Cả hai lượt có cảnh báo trả ID nguồn khớp quy tắc. Cần sửa và gửi duyệt lại bảy mục trên, sau đó thử lại các ca bị ảnh hưởng. M-01 và M-02 cần bộ đánh giá có nhãn độc lập. Số ca hồi quy ở đây không dùng để tính các chỉ số đó.
