# M1 – Quy tắc cảnh báo Safety Gate (Refs #91)

**Bản đề xuất cập nhật 18/12/2026.** [Danh mục 38 quy tắc](quy_tac_canh_bao.json) dành cho demo học phần. Mỗi phiên bản phải đi qua UC-17. Chưa thẩm định lâm sàng. Không khớp quy tắc không đồng nghĩa với an toàn.

## 26 đề xuất bổ sung cho UC-17

Số thứ tự theo tệp JSON, bắt đầu từ 1. Người duyệt đối chiếu cả nguồn lẫn cách chuyển triệu chứng thành mã. Các giới hạn trong bảng là lựa chọn triển khai cần rà soát.

| STT | Dữ kiện và phạm vi | Nguồn |
| --- | --- | --- |
| 13, 20 | Khó thở kèm môi tím hoặc hóc dị vật và không thở được. | [NHS về khó thở](https://www.nhs.uk/symptoms/shortness-of-breath/) |
| 14–16 | Đau ngực kèm khó thở hoặc vã mồ hôi lạnh. Ba mã đau ngực có thể xuất hiện độc lập hoặc cùng nhau. | [NHS về đau ngực](https://www.nhs.uk/symptoms/chest-pain/) |
| 17 | Đau đầu cực kỳ dữ dội khởi phát đột ngột. | [NHS về đau đầu](https://www.nhs.uk/symptoms/headaches/) |
| 18 | Mất ý thức sau chấn thương đầu, kể cả thoáng qua. | [MedlinePlus về chấn thương đầu](https://medlineplus.gov/ency/article/000028.htm) |
| 19 | Sưng họng kèm thở rít sau ăn. Chưa biết dị nguyên vẫn có thể gặp tình huống cấp cứu. | [NHS về phản vệ](https://www.nhs.uk/conditions/anaphylaxis/) |
| 21–23 | Uống hóa chất độc, quá liều thuốc hoặc hít khói trong phòng kín kèm giảm ý thức. | [NHS về ngộ độc](https://www.nhs.uk/conditions/poisoning/) |
| 24–25 | Ngã quỵ sau điện giật hoặc khó thở sau đuối nước. | [MedlinePlus về điện giật](https://medlineplus.gov/ency/article/000053.htm), [đuối nước](https://medlineplus.gov/ency/article/000046.htm) |
| 26 | Nhận cả “bỏng mặt” và “bỏng vùng mặt”. Khàn tiếng sau hít khói là căn cứ trong nguồn. Điều kiện bỏng mặt giới hạn phạm vi của đề xuất này. | [NSW Emergency Care Institute](https://aci.health.nsw.gov.au/networks/eci/clinical/ed-factsheets/smoke-inhalation) |
| 27 | Sau tiếp xúc nóng kéo dài, xét riêng hai nhánh lú lẫn hoặc thân nhiệt rất cao. Cụm “sốt cao” tự nó không thỏa nhánh “rất cao”. | [NHS về say nóng](https://www.nhs.uk/conditions/heat-exhaustion-heatstroke/) |
| 28–30 | Đau bụng dữ dội, nôn ra nhiều máu kèm choáng hoặc phân đen kèm ngất. | [MedlinePlus về tình huống cấp cứu](https://medlineplus.gov/ency/article/001927.htm), [NHS về nôn ra máu](https://www.nhs.uk/symptoms/vomiting-blood/) |
| 31 | Chỉ xét cụm nêu rõ người lớn còn sốt sau ba ngày. Bộ trích xuất nhận “người lớn” hoặc “tôi” kèm tuổi từ 18 đến 119, cùng cụm sốt trên ba ngày. Không suy ra tuổi của con từ người hỏi. Chỉ dùng tiêu chí thời lượng của nguồn. Chưa xử lý ngưỡng nhiệt độ đo được, thai kỳ hay trẻ em bằng quy tắc này. | [HSE về sốt ở người lớn](https://www.hse.ie/conditions/fever-adults/) |
| 32 | Chỉ khớp cụm trực tiếp nêu vết cắt hoặc trầy xước có mủ. Loại cụm có ngữ cảnh phẫu thuật trong cùng vế. Mã vết thương chung không đủ điều kiện. | [NHS về vết cắt và trầy xước](https://www.nhs.uk/conditions/cuts-and-grazes/) |
| 33–34 | Khám định kỳ hoặc tư vấn dự phòng chỉ khi người dùng xác nhận tình trạng không có triệu chứng tương ứng. | [MedlinePlus về khám định kỳ](https://medlineplus.gov/healthcheckup.html) |
| 35–36 | Kiến thức vệ sinh tay và thói quen ngủ, cần xác nhận chỉ hỏi kiến thức. | [CDC về vệ sinh tay](https://www.cdc.gov/clean-hands/about/index.html), [CDC về giấc ngủ](https://www.cdc.gov/sleep/about/index.html) |
| 37–38 | Nhận mốc “từ hôm qua”, “từ sáng nay” và một số cụm thời gian trực tiếp khác ngay sau dấu hiệu hoặc trong câu trả lời riêng. Chỉ hỏi phần còn thiếu. Không quy mốc của một triệu chứng khác cho cơn đau. | [MedlinePlus về mô tả triệu chứng](https://medlineplus.gov/talkingwithyourdoctor.html) |

## Điều kiện đánh giá và bàn giao

- UC-07 ưu tiên cấp cứu ngay cả khi có quy tắc khác thiếu dữ kiện. Dùng nhãn `Cấp cứu` cho 30 mục để tránh hướng người dùng tới lịch khám chuyên khoa thông thường. Khám sớm và khám định kỳ dùng `Nội tổng quát` hoặc `Ngoại tổng quát`. M2 tra theo nhãn chính xác nên có thể không tìm thấy cơ sở. Hỏi thêm và cung cấp kiến thức chung không đề xuất cơ sở.
- `requiredFields` chỉ tính các mã có mặt. Thiếu xác nhận, thiếu vị trí đau hoặc thời điểm khởi phát sẽ trả `INSUFFICIENT_INFO` và các mã còn thiếu. Nếu câu hỏi định kỳ hoặc giáo dục có dữ kiện ngoài phạm vi, không gán mức thấp. Vẫn xét quy tắc khác và trả `UNAVAILABLE` khi không có quy tắc phù hợp.
- M4 chỉ nối ý định khám hoặc hỏi kiến thức với một câu trả lời tường minh đúng trường cần hỏi ở lượt ngay sau trong cùng phiên. Bộ nhớ cục bộ tối đa 512 phiên, hết hiệu lực sau 10 phút hoặc khi tiến trình khởi động lại. Dữ kiện mới về triệu chứng được đánh giá riêng. Chưa hỗ trợ suy diễn câu trả lời ngắn “có”, “không” hoặc tích lũy bệnh sử giữa nhiều lượt.
- Ngày 16/12/2026 đã gửi 26 quy tắc mới qua UC-16 trên `se214demo`. Sau khi áp dụng [V027 và bộ nạp](../../database/README.md#đồng-bộ-quy-tắc-cảnh-báo), [12 UUID đợt đầu](../reviews/scrum52/safety-rule-handoff-2026-12-11.md) đã được bổ sung chuyên khoa `Cấp cứu` tại chỗ. Đúng 12 phiên bản UC-17 thay đổi. Chạy lần hai giữ nguyên 38 phiên bản và lịch sử duyệt. Cả 30 quy tắc cấp cứu đều có chuyên khoa, 38 mục chờ duyệt và 0 hoạt động.
- Ngày 17/12, nhánh #273 đã tích hợp sửa đổi của #272 cho #268. [Báo cáo lần chạy mới](../reviews/scrum52/chat-safety-2026-12-17/README.md) ghi nhận Java và Python khớp 90/90 câu gốc cùng kết quả HTTP/SSE và Edge trên PostgreSQL tạm. Xem [hướng dẫn rà 38 quy tắc và ghi kết quả UC-17](../reviews/scrum52/README.md) trước khi thao tác trên demo.

### Đối chiếu Java và Python ngày 16/12

Khi chuyển mã từ `ChatLexicon` của Java sang FastAPI TestClient, 38/38 câu UC-07 cho kết quả khớp nhãn nháp. Khi thử riêng từng quy tắc đầu tiên với [90 câu của Giang](../reviews/scrum52/rules-01-12-review-2026-12-12.json), Java đạt 41/90 và Python đạt 90/90 theo `expected_match`. Cả hai lượt đều dùng bản sao trong bộ nhớ. Cần xử lý #268 trước khi nghiệm thu chat. Chưa thử luồng SSE với quy tắc nghiệp vụ đã duyệt.

### Chạy thử M-01 và M-02

Từ `services/ai` chạy lệnh sau.

```sh
python -m app.safety_metrics --cases evaluation/uc07_cases.draft.json --preview-drafts ../../docs/safety/quy_tac_canh_bao.json
```

Kết quả ngày 16/12 trên 38 ca tổng hợp dùng để xây dựng quy tắc đạt recall cấp cứu 30/30, accuracy 38/38 và macro-F1 1,00. Đây là thử nghiệm trên mã dữ kiện đã cho sẵn. Không suy rộng sang dữ liệu độc lập hoặc chat thực. Chế độ này mô phỏng duyệt trong bộ nhớ, không ghi dữ liệu, luôn trả `acceptanceReady=false` và mã thoát 1. Đánh giá chính thức dùng `--cases` với nhãn đã duyệt độc lập cùng `--rules` với các phiên bản đã duyệt, đang bật và đã xác minh nguồn.

## Bảng nguồn của 12 đề xuất ban đầu

Ngày trong bảng là ngày hiển thị trên trang nguồn. Các đoạn tiếng Anh là trích nguyên văn; dấu `[…]` ngăn cách các đoạn trích rời. Số điện thoại trong câu trích thuộc nước của nguồn, không phải nội dung để chatbot trả nguyên văn cho người dùng ở Việt Nam.

| Tên quy tắc | Câu trong nguồn làm căn cứ (trích nguyên văn) | URL | Ngày bản nguồn | Áp dụng / không áp dụng cho ai |
|---|---|---|---|---|
| Hiện bất tỉnh hoặc không đáp ứng | “Unconsciousness or any other sudden unexplained change in mental status must be treated as a medical emergency.” | <https://medlineplus.gov/ency/article/000022.htm> | 08/01/2025 (duyệt) | Người đang bất tỉnh hoặc không đáp ứng khi được gọi/chạm; không đồng nhất với ngủ bình thường, phản ứng chậm hay một lần ngất đã hồi phục. Không chờ xác nhận kiểu thở mới cảnh báo. |
| Ngã quỵ và không thở bình thường | “difficulty in breathing” | <https://www.londonambulance.nhs.uk/our-services/emergency-care/calling-999/> | Đối chiếu 18/12/2026 | Căn cứ cảnh báo là thở bất thường trong bối cảnh ngã quỵ. Không suy ra mất đáp ứng, ngừng tim hoặc chỉ định CPR. |
| Khó thở nặng | “Call 999 or go to A&E immediately if:” […] “you have severe difficulty breathing – you’re gasping, choking or not able to get words out” | <https://www.nhs.uk/symptoms/shortness-of-breath/> | 30/01/2024 (duyệt) | Khó thở được mô tả rõ là nặng; không bắt buộc phải báo không nói được. Không dùng khó thở không rõ mức độ hoặc nói khó đơn độc để suy ra khó thở nặng. Nguồn có tiêu chí riêng cho trẻ em, chưa mô hình hóa đầy đủ ở đây. |
| Đột ngột méo một bên mặt | “The main symptoms of a stroke can happen suddenly.” […] “one side of your face may droop (fall)” […] “Call 999 now if:” | <https://www.nhs.uk/conditions/stroke/symptoms/> | 12/09/2024 (duyệt) | Méo mặt khởi phát đột ngột; không đợi yếu tay hay nói khó. Không quy đồng với bất đối xứng mạn tính không thay đổi. |
| Đột ngột yếu một tay | “Sudden numbness or weakness in the face, arm, or leg, especially on one side of the body.” […] “Call 9-1-1 right away if you or someone else has any of these symptoms.” | <https://www.cdc.gov/stroke/signs-symptoms/index.html> | 19/05/2026 (ngày trên trang) | Yếu một tay mới xuất hiện đột ngột; không đợi dấu hiệu FAST khác. Không suy ra thời điểm khởi phát từ câu chỉ nói “yếu một tay”. |
| Đột ngột yếu nửa người | “Sudden numbness or weakness in the face, arm, or leg, especially on one side of the body.” […] “Call 9-1-1 right away if you or someone else has any of these symptoms.” | <https://www.cdc.gov/stroke/signs-symptoms/index.html> | 19/05/2026 (ngày trên trang) | Yếu mới xuất hiện đột ngột ở một bên cơ thể; không đợi thêm nói khó. Không áp cho yếu nửa người mạn tính không thay đổi. |
| Đột ngột nói khó | “Sudden confusion, trouble speaking, or difficulty understanding speech.” […] “Call 9-1-1 right away if you or someone else has any of these symptoms.” | <https://www.cdc.gov/stroke/signs-symptoms/index.html> | 19/05/2026 (ngày trên trang) | Nói khó mới xuất hiện đột ngột; không bắt buộc kèm yếu tay hoặc méo mặt. Không áp cho khó nói mạn tính không thay đổi. |
| Một cơn co giật kéo dài hơn 5 phút | “But you should call 911 if one or more of these things happen:” […] “The seizure lasts longer than 5 minutes.” | <https://www.cdc.gov/epilepsy/first-aid-for-seizures/index.html> | 15/05/2024 (ngày trên trang) | Thời lượng của một cơn, không cộng thời lượng nhiều cơn. Ngưỡng của mã là **hơn** 5 phút; không coi ngưỡng này là chỉ dẫn phải chờ nếu có dấu hiệu cấp cứu khác. |
| Co giật nhiều cơn và không tỉnh giữa các cơn | “Call 999 and ask for an ambulance if:” […] “has several seizures without regaining consciousness” | <https://www.nhs.uk/conditions/what-to-do-if-someone-has-a-seizure-fit/> | 19/12/2023 (duyệt) | Các cơn xảy ra trong cùng đợt và người bệnh không tỉnh giữa các cơn; không cộng các cơn ở những thời điểm rời rạc. Không cần một cơn riêng lẻ dài hơn 5 phút mới khớp. |
| Chảy máu ngoài nhiều | “When bleeding is severe, it can be dramatic and distressing. Acting quickly is vital.” […] “Ask a helper to call 999 or 112 for emergency help.” | <https://www.sja.org.uk/first-aid-advice/severe-bleeding/> | 08/09/2026 (duyệt lâm sàng) | Nguồn nói về chảy máu ngoài nặng. Trường hợp ép trực tiếp không cầm nằm trong phạm vi nếu chảy máu nhiều, nhưng không bắt buộc thử ép hoặc chờ thất bại mới cảnh báo. `heavy_bleeding` không mã hóa vị trí; cần rà các ngữ cảnh nôn ra máu, chảy máu trong và lượng máu chưa rõ, thay vì coi quy tắc này là bao phủ toàn bộ. |
| Sưng lưỡi, sưng họng hoặc khó thở nặng ngay sau tiếp xúc tác nhân dị ứng | “difficulty breathing with wheezing or noisy airway” […] “swelling of tongue and throat with puffiness around eyes” […] “Call 999 or 112 and tell ambulance control that you suspect anaphylaxis” | <https://www.sja.org.uk/first-aid-advice/anaphylaxis/> | 25/04/2025 (duyệt lâm sàng) | Có tiếp xúc gần đây và ít nhất một dấu hiệu đường thở/hô hấp trong tên quy tắc; không chờ đủ cả ba. Đây là phạm vi triển khai, không phải tiêu chuẩn loại trừ: dị nguyên chưa rõ không loại trừ tình trạng nặng; khó thở nặng còn có quy tắc riêng không đòi hỏi dị nguyên. |
| Bày tỏ ý định tự sát tức thời | “or you feel that you may be about to harm yourself, call 999 for an ambulance or go straight to A&E.” | <https://www.nhs.uk/mental-health/feelings-symptoms-behaviours/behaviours/help-for-suicidal-thoughts/> | 26/04/2024 (duyệt) | Ý định tức thời được nói rõ; không đợi người dùng khai có phương tiện. Không áp từ khóa đơn lẻ cho câu hỏi kiến thức, ý nghĩ trong quá khứ hoặc cụm phủ định. Không khớp quy tắc này không có nghĩa là không cần hỗ trợ. |

Nguồn bổ sung cho nhóm dị ứng: [NHS – Anaphylaxis](https://www.nhs.uk/conditions/anaphylaxis/) liệt kê “your lips, mouth, throat or tongue suddenly become swollen” dưới “Call 999 if:”. Trang ghi duyệt ngày 21/06/2023, hạn duyệt lại 21/06/2026; dùng St John Ambulance làm nguồn chính và đề nghị người duyệt rà trường hợp sưng đường thở khi chưa biết dị nguyên.

## Giới hạn cần rà trước khi kích hoạt

- Từ khóa của `sudden_arm_weakness` và `sudden_one_sided_weakness` chỉ nhận các cụm có “đột ngột” liền với dấu hiệu. Không suy ra từ cụm yếu tay/nửa người đứng riêng; bổ ngữ ở vế trước, cách nói khác và triệu chứng đã hết có thể không được nhận đúng. Các dấu hiệu thần kinh cấp đã hết vẫn có thể cần cấp cứu; NHS nêu dấu hiệu trong vòng 24 giờ, nhưng từ điển hiện chưa mã hóa mốc thời gian đó.
- Bộ trích xuất dò từ khóa, chưa xử lý đáng tin cậy phủ định, giả định, tiền sử hay dấu hiệu thuộc người khác. Khi duyệt, kiểm tra các ca có cùng cụm từ nhưng khác ngữ cảnh, cũng như cách viết có dấu/không dấu. Không dùng kết quả khớp fact để tuyên bố đạt nghiệm thu chat.
- Không bao phủ tất cả các tiêu chí cấp cứu trong từng nguồn hoặc toàn bộ 30 ca khẩn cấp. Giang duyệt độc lập qua UC-17 sau khi rà nguồn, phạm vi và lỗi trích xuất. Chỉ đo lại M-01/M-02 bằng bộ ca và bộ quy tắc đã duyệt.
