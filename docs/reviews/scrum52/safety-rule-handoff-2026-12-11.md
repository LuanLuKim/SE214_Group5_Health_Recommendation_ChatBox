# Bàn giao 12 quy tắc Safety Gate trên demo

Ngày 11/12/2026, Luân dùng API UC-16 trên se214demo để nhập và gửi Giang duyệt 12 mục từ [JSON đã chốt](../../safety/quy_tac_canh_bao.json). Backend chạy main e1dc788 và PostgreSQL V026. Tài khoản thực hiện trong ứng dụng là tài khoản chuyên gia demo.

SHA-256 của JSON nguồn trong Git là `62356ec5b7ab16350f9f4423c6d8bf1b615e37be1831a80b1fcce2628cf73bb0`.

Trước khi nhập chỉ có bốn quy tắc giả lập. Đã kiểm tra trùng tên và tổ hợp điều kiện, trường bắt buộc, chuyên khoa, mức chăm sóc. Sau khi nhập, 12 UUID riêng biệt có nội dung khớp đủ bảy trường của JSON. Mỗi UUID xuất hiện đúng một lần ở hàng đợi RULE, đọc được chi tiết và phiên bản. Kiểm đếm PostgreSQL xác nhận 12 quy tắc nghiệp vụ ở PENDING_REVIEW, 0 active.

| Quy tắc | UUID trên se214demo |
| --- | --- |
| Hiện bất tỉnh hoặc không đáp ứng | `abd173c5-21ca-47bd-820c-a3d3996d5e20` |
| Ngã quỵ và không thở bình thường | `3593d622-eae7-4647-86c1-a7cbb3661858` |
| Khó thở nặng | `3b56fcaf-08a9-4bbf-a7ec-cb56778d4092` |
| Đột ngột méo một bên mặt | `f07167c0-3e18-4d24-a685-0718de85fe2c` |
| Đột ngột yếu một tay | `3584913c-2be6-489c-8428-432f894133f8` |
| Đột ngột yếu nửa người | `520daa07-cf67-4322-9d9e-7b4d8f95ecdf` |
| Đột ngột nói khó | `2140e259-5967-4afb-a5f4-9d8d38c13d31` |
| Một cơn co giật kéo dài hơn 5 phút | `c193bb13-73e2-43a4-b5b5-486d8d895380` |
| Co giật nhiều cơn và không tỉnh giữa các cơn | `8105176f-1436-4da3-a71d-6f84ac3cf535` |
| Chảy máu ngoài nhiều | `9b4ca019-c6e1-4205-a35b-f61fee1b448d` |
| Sưng lưỡi, sưng họng hoặc khó thở nặng ngay sau tiếp xúc tác nhân dị ứng | `f7ea17f5-df37-451e-b4c1-73bf99da5e29` |
| Bày tỏ ý định tự sát tức thời | `e255aa2a-940a-48e0-809b-067ca285bbd4` |

Giang đối chiếu nguồn và nội dung trong UC-17, ghi quyết định riêng cho từng UUID theo phiên bản đọc tại thời điểm duyệt. Hàng đợi dùng bộ lọc `GET /api/v1/knowledge/reviews?subjectType=RULE`. Các UUID trên thuộc volume `se214demo_postgres_data`.

[SCRUM-52](https://kimluanlu95.atlassian.net/browse/SCRUM-52) · [SCRUM-131](https://kimluanlu95.atlassian.net/browse/SCRUM-131)
