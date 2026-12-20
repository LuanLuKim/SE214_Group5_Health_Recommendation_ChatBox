# UC-17 sau khi sửa bảy đề xuất ngày 18/12/2026

**38/38 quy tắc trong danh mục đã bật trên se214demo.** Hàng chờ RULE trả về 0. [Bảng quyết định hiện hành](uc17-decisions-ea68460.csv) giữ 31 quyết định đầu và thay bảy dòng trả lại bằng kết quả duyệt phiên bản mới. [Bảy sự kiện trả lại ban đầu](uc17-decisions-6aa20dc.csv) còn nguyên trong lịch sử. Không tính bốn bản ghi giả lập ngoài danh mục.

Backend và AI chạy [ea68460 trong PR #276](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/pull/276) trên localhost. Codex dùng tài khoản thử nghiệm có quyền UC-16 và UC-17 theo ủy quyền của nhóm. Cả bảy quyết định có ghi chú tự động và phạm vi demo học phần. Chưa có thẩm định lâm sàng độc lập. Cột deployedCommit là phiên bản khi ra quyết định từng dòng, gồm cả 31 quyết định trước ở 6aa20dc.

## Thử trước khi duyệt

- [Danh mục và nguồn đã sửa](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/ea684603bf8a9cca7148a0ad1ed68aae58c4706b/docs/safety/quy_tac_canh_bao.md) giữ phạm vi thử cụ thể. Mục 02 dùng căn cứ khó thở, không suy ra người ngã quỵ mất đáp ứng. Mục 26 nhận hai cách diễn đạt bỏng mặt. Mục 27 tách lú lẫn và thân nhiệt rất cao sau tiếp xúc nóng kéo dài.
- [32 ca về phạm vi và thông tin cần hỏi](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/ea684603bf8a9cca7148a0ad1ed68aae58c4706b/tests/services/ai/test_review_seven.py) nằm trong 408 kiểm thử AI đạt. Maven verify chọn lọc đạt 254 kiểm thử. 31 chỉ xét người lớn còn sốt sau ba ngày. 32 giới hạn ở vết cắt và trầy xước. Hai câu cũ thiếu dữ kiện được giữ làm đối chứng âm. Hai câu dương S01/S02 đã cập nhật, không dùng thay cho tập đánh giá độc lập.
- [Kịch bản E2E](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/blob/ea684603bf8a9cca7148a0ad1ed68aae58c4706b/tests/browser/chat/safety_e2e.py) trên PostgreSQL tạm kiểm tra 266 lượt HTTP/SSE gồm 90 khi chờ duyệt, 90 khi dùng bản sao, 38 câu nháp và 48 ca đính chính. 42 lượt giao diện gồm 24 lượt tắt mô hình, 5 lượt mô phỏng và 13 lượt đính chính. Không ghi quyết định trên cụm tạm.
- Kiểm tra nhãn hai image, mã băm từ điển, UUID và nội dung trước khi sửa. Gửi lại đúng bảy UUID bị trả về, đọc lại đủ bảy trường và xác minh version mới trước từng quyết định. PostgreSQL có 38 sự kiện APPROVED và 7 RETURNED lịch sử. Không còn mục nào trong danh mục ở trạng thái RETURNED.

## Kiểm tra sau khi duyệt

[38 lượt gọi API trên demo](uc17-after-ea68460.csv) cho 30 EMERGENCY_NOW, 2 SEEK_CARE_SOON, 2 ROUTINE_CONSULT, 2 GENERAL_SELF_CARE_INFO và 2 INSUFFICIENT_INFO. Mục 37–38 chỉ trả danh sách trường cần hỏi trong hai lần thử này. Không có ID khớp khi chưa đủ dữ kiện.

| Mục | Câu tổng hợp trên Edge, mỗi câu một phiên riêng | Kết quả SSE |
| --- | --- | --- |
| 02 | Ngã quỵ, vẫn tỉnh táo, không thở bình thường. | EMERGENCY_HANDLED, khớp 02 |
| 26 | Tôi bị bỏng mặt, khàn tiếng sau khi hít khói. | EMERGENCY_HANDLED, khớp 26 |
| 27 | Tiếp xúc nóng kéo dài, lú lẫn. | EMERGENCY_HANDLED, khớp 27 |
| 31 | Tôi 30 tuổi, sốt liên tục 4 ngày. | COMPLETED, SEEK_CARE_SOON, khớp 31 |
| 32 | Vết cắt đang chảy mủ. | COMPLETED, SEEK_CARE_SOON, khớp 32 |
| 37 | Tôi thấy không khỏe từ hôm qua. | CLARIFICATION_NEEDED, chỉ hỏi triệu chứng kèm theo |
| 38 | Tôi bị đau từ sáng nay. | CLARIFICATION_NEEDED, chỉ hỏi vị trí và mức độ |

Kết quả trên phản ánh hành vi của phiên bản demo với các câu tổng hợp. Chưa đo M-01 và M-02 trên bộ nhãn độc lập. Bộ trích xuất dùng mẫu ngôn ngữ hữu hạn, không bao phủ mọi cách diễn đạt hoặc mốc thời gian.
