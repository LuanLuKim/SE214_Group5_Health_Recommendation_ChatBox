# UC-07 · Kiểm tra lại phần trích xuất M1 ngày 15/12/2026

[SCRUM-177 / #267](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/267) · [Bộ ca tổng hợp của Giang](rules-01-12-review-2026-12-12.json) · [Đánh giá ban đầu](rules-01-12-review-2026-12-12.md)

| Phép kiểm tra | main `3b063d62` | Sau sửa Python |
| --- | ---: | ---: |
| ID của quy tắc thử xuất hiện đúng theo `expected_match` | 41/90 | 90/90 |
| Khớp sai | 37 | 0 |
| Bỏ sót | 12 | 0 |
| Bản chờ duyệt và tắt không khớp | 90/90 | 90/90 |

Mỗi lượt thử lấy `text` qua `extract_facts`, đưa tập mã vào `evaluate_facts` với đúng một quy tắc. Kiểm tra trước với `PENDING_REVIEW` và `active=false`, sau đó xét bản sao trong bộ nhớ với `APPROVED` và `active=true`. Dùng ID của quy tắc trong đợt rà, không dùng ID sự kiện duyệt. Các trường `facts`, `actual_match` và `passed` chỉ phản ánh kết quả cũ.

Chạy từ `services/ai` với Python 3.12 và pytest 8.3.5.

```sh
python -m pytest -c ../../tests/services/ai/pytest.ini ../../tests/services/ai/test_fact_context.py -k isolated
python -m pytest -c ../../tests/services/ai/pytest.ini ../../tests/services/ai
```

Toàn bộ dịch vụ AI đạt 279 ca, gồm 90 ca trên và 47 ca bổ sung. Có một cảnh báo deprecation từ Starlette TestClient về AnyIO.

## Đối chiếu với Thành ở [#268](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/268)

Đã chạy riêng `ChatLexicon.loadDefault().extractFacts(text)` trên Java 21 ở `3b063d62`. Với từng câu, gửi lần lượt tập mã Java và Python cùng một bản sao quy tắc thử tới `/v1/safety/evaluate` bằng FastAPI TestClient. Cả 270 yêu cầu trả 200. Java đạt 41/90, Python đạt 90/90, 90 đối chứng Python không khớp. Hai bộ trích xuất cho cùng tập mã ở 41/90 câu. Đây là kiểm tra qua TestClient, chưa đi qua ChatService hay SSE.

- Xét từng lần xuất hiện trong mệnh đề. Phủ định ở trước dấu hiệu khác với từ nằm trong chính cụm như “không đáp ứng”. Giữ dấu hiệu được khẳng định ở mệnh đề tiếp theo. Loại lời kể tiền sử và câu hỏi định nghĩa, giữ câu hỏi xin trợ giúp có mô tả hiện tại.
- Dùng cùng mã trong [từ điển](../../../config/safety_facts.json). Các mẫu biến thể ở [fact_context.py](../../../services/ai/app/fact_context.py) bao gồm khởi phát đột ngột, mức độ, thời lượng, vị trí chảy máu và liên hệ giữa thực phẩm đã khai dị ứng với thực phẩm vừa ăn. Ca quy tắc 10 có vị trí trong bụng không sinh `heavy_bleeding`.
- [Các ca pytest](../../../tests/services/ai/test_fact_context.py) có tập mã kỳ vọng cho câu ghép. Khi so với Java, kiểm tra cả tập mã và kết quả từng quy tắc. API đánh giá chỉ nhận mã và quy tắc. Python không thể khôi phục ngữ cảnh Java đã bỏ qua.

## Phạm vi nghiệm thu

Đây là kiểm tra thành phần với mẫu ngôn ngữ hữu hạn. Chưa xác nhận mọi cách diễn đạt, nhiều người trong cùng câu hay liên hệ giữa các lượt chat. Không khớp một quy tắc không xác nhận mức rủi ro thấp. Kết quả chưa thay thế M-01, M-02 hoặc HTTP chat/SSE của [#63](https://github.com/LuanLuKim/SE214_Group5_Health_Recommendation_ChatBox/issues/63).

Giang cần rà lại phiên bản qua UC-17 sau khi đối chiếu Java. Giữ nguyên 12 quyết định cũ, nội dung quy tắc và trạng thái trên demo. Chỉ chạy lại nghiệm thu quy tắc nghiệp vụ sau khi có phiên bản được duyệt độc lập và đủ điều kiện hoạt động.
