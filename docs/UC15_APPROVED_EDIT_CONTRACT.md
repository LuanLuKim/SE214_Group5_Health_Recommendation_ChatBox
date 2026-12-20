# UC-15 — Sửa bài đã duyệt, bổ sung #45

Giang chốt ngày 13/12/2026: sửa trực tiếp cùng ID; chấp nhận tạm ẩn bài
trong thời gian chỉnh sửa và chờ duyệt, bắt đầu từ lúc lưu thành công.
Backend thực hiện trên #45; giao diện thực hiện sau trên #123.

## Trạng thái và quyền

| Thao tác     | Bài viết                          | Mẫu kế hoạch                            |
| ------------ | --------------------------------- | --------------------------------------- |
| GET biên tập | Mọi trạng thái; không ghi dữ liệu | Giữ nguyên                              |
| PATCH        | DRAFT, RETURNED, APPROVED         | Chỉ DRAFT, RETURNED                     |
| DELETE       | Chỉ DRAFT, RETURNED               | Chỉ DRAFT, RETURNED; chặn nếu đang dùng |
| POST submit  | Chỉ DRAFT, RETURNED               | Chỉ DRAFT, RETURNED                     |

Giữ `PERM_CONTENT_MANAGE`, CSRF, DTO và allowlist input hiện có. Không
cho sửa PENDING_REVIEW/RETIRED hoặc tự truyền trạng thái/ngày xác minh.
Không cấp thêm quyền duyệt UC-17.

## Khi lưu

- Kiểm tra toàn bộ nội dung/nguồn trước khi ghi. Lưu thành công giữ ID và
  metadata tạo; chuyển về DRAFT; xóa verifiedAt/submittedAt/submittedBy;
  tăng revision và ghi người/thời điểm sửa.
- Chỉ đọc, hủy form hoặc lưu lỗi không rút bài khỏi công khai. Việc hủy
  form là hành vi frontend, không cần endpoint hủy của backend.
- Bài Nháp không xuất hiện ở tra cứu công khai hoặc làm nguồn RAG. Sau
  gửi duyệt và được duyệt lại, UC-10 công khai bài hiện tại trên cùng ID.
- Xóa và gửi duyệt không dùng chung quyền mở rộng của PATCH: không xóa
  hoặc gửi trực tiếp một bài vẫn đang APPROVED.

## Chunk/RAG

Mỗi PATCH bài viết thành công thu hồi toàn bộ chunk đang gắn với bài:
`review_status=RETIRED`, `rag_eligible=false`. Áp dụng cả thay đổi nội dung,
nguồn/metadata và lưu giá trị không đổi để không tái sử dụng quyết định
chunk dựa trên bản bài cũ. Giữ chunk và review event để đối chiếu, không xóa.

Cập nhật bài và thu hồi chunk trong một SQL statement, theo thứ tự khóa
bài rồi chunk. Lỗi/không khớp revision không được thu hồi riêng chunk hoặc
để bài đổi trạng thái nửa chừng. UC-17 hiện chỉ bật chunk APPROVED, nên
duyệt lại bài không tự bật lại chunk RETIRED; không cần sửa handler #58
để thực hiện chính sách này. Contract/invalidation được ghi ở phần UC-15.

Không tự tạo, dịch, chia lại hoặc duyệt chunk khi PATCH. Chunk mới cần đi
qua luồng M7/UC-17 hiện có, ngoài phạm vi bổ sung giao diện sửa bài. Không
thay đổi importer trong phase 1 này.

## Phase và nghiệm thu

- Phase 1 #45: contract, update policy riêng cho bài, ghi/thu hồi chunk
  nguyên tử và kiểm tra hồi quy cần thiết cho thay đổi.
- Phase 2 #45: nghiệm thu HTTP toàn luồng, duyệt lại/RAG và các ca biên
  đồng thời/phân quyền. Sau đó mới chuyển sang giao diện #123.
- TC-15-05 chỉ được kết luận hoàn tất sau khi cả backend và frontend đã
  được nghiệm thu; phase 1 chưa đủ để đóng #45/#123.
