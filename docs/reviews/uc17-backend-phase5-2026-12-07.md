# UC-17 — Nghiệm thu backend phase 5 (#58)

Ngày chạy: 07/12/2026. Nhánh `58-uc-17-ra-soat-va-phe-duyet-noi-dung-xu-l`, commit nền `4ef898026256b3904e68fa95eba240ce9c92643f`, cùng thay đổi kiểm thử/tài liệu phase 5 chưa commit.

## Phạm vi và môi trường

- Nguồn yêu cầu: [contract UC-17](../UC17_REVIEW_CONTRACT.md), [đặc tả UC](../requirements/Dac_ta_Use_Case_chuan_hoa_19_UC.docx), [test case TC-17](../testing/TEST_CASES_19_UC.md).
- Các test API dùng MockMvc với filter chain Spring Security thật, JWT ký trong môi trường test, RBAC/CSRF, transaction và PostgreSQL nhúng thật; Flyway áp dụng tới V025. Bản sao kiểm thử nằm dưới `tests/results/uc58-phase5-check` để tách compiled classes khỏi IDE.
- Dữ liệu đều là fixture tổng hợp `[TEST]`, URL `example.invalid`; không nạp dữ liệu bệnh nhân hoặc sửa dữ liệu demo để thử quyết định duyệt.
- Test gửi quy tắc sang Safety Gate dùng `PythonServiceClient` giả lập, kiểm tra payload và việc backend chấp nhận kết quả đúng contract. Đây không phải đo chất lượng thuật toán M1, câu trả lời LLM, recall khẩn cấp hoặc khả năng không chẩn đoán/kê đơn.
- Node local 22.19.0, npm 11.7.0; yêu cầu chuẩn của project là Node 24. Kết quả web local được ghi đúng môi trường chạy, không thay thế CI Node 24.

## Kết quả chạy

| Kiểm tra                                                                      | Kết quả                                                           | Bằng chứng cục bộ (được gitignore)       |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------- |
| `ReviewApiTest`, `AgentCheckApiTest`, `ChunkReviewApiTest`, `FeedbackApiTest` | 42 test đạt, 0 lỗi, 0 bỏ qua                                      | `tests/results/uc58-phase5-targeted.log` |
| Toàn bộ `mvn -f backend/pom.xml verify`                                       | 435 test đạt, 0 lỗi, 0 bỏ qua; BUILD SUCCESS                      | `tests/results/uc58-phase5-verify.log`   |
| `npm run check`                                                               | Đạt: 77 web test + 7 contract test, typecheck và production build | `tests/results/uc58-phase5-web.log`      |
| Docker backend/PostgreSQL 17                                                  | Đạt: 4 container healthy, PostgreSQL 17.11, Flyway V025           | `tests/results/uc58-phase5-docker.log`   |

## Đối chiếu TC-17 ở phía backend

Maven kết thúc với exit code 0 và BUILD SUCCESS. Log có thông báo Surefire chờ tắt JVM 30 giây sau `System.exit(0)`; kết quả tổng hợp là 435 test đạt, không có test lỗi hoặc bỏ qua.

Smoke Docker xác nhận health/tra cứu công khai trả 200; các route review, feedback, danh sách/chi tiết agent-checks trả 401 khi chưa đăng nhập; OpenAPI có đủ route agent-checks và enum CHUNK. Metadata PostgreSQL xác nhận cả bảng chunks và agent_checks đã tồn tại. Bằng chứng: `tests/results/uc58-phase5-smoke.log`.

| Ca       | Phần đã kiểm chứng bằng API/test tích hợp                                                                                                                                                                     | Bằng chứng                                                                                                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-17-01 | Hàng đợi chung, lọc/phân trang; ARTICLE/TEMPLATE/RULE/CHUNK. CHUNK DRAFT hoặc PENDING_REVIEW đều chờ duyệt; không bịa người/thời điểm gửi cho dữ liệu loader                                                  | `ReviewApiTest.mixedQueueFiltersPaginatesAndReadsDetailsWithoutAuthoringPermission`, `ChunkReviewApiTest.loadedPassagesWaitInTheSharedQueueWithTheirWarningsAndOriginalText`                                                                                                                  |
| TC-17-02 | Sau duyệt bài mới được tra cứu công khai; actor và version lưu trong audit, không duyệt trùng                                                                                                                 | `ReviewApiTest.approvalPublishesArticleAndRecordsTheAuthenticatedReviewerExactlyOnce`                                                                                                                                                                                                         |
| TC-17-03 | RETURNED thiếu lý do bị từ chối trước khi ghi; trường actor giả mạo bị từ chối                                                                                                                                | `ReviewApiTest.validationRejectsForgedActorsMissingReasonsAndUnsupportedTypesBeforeWritingEvents`, `ChunkReviewApiTest.returningNeedsAReasonAndAStaleOrRepeatedDecisionIsRefused`                                                                                                             |
| TC-17-04 | Mẫu chưa duyệt/bị trả lại không chọn được ở UC-12; bài trả lại không công khai; chunk trả lại không vào RAG; rule trả lại không vào payload Safety Gate                                                       | `ReviewApiTest.approvedTemplatesBecomeSelectableInM6WhilePendingAndReturnedTemplatesStayUnavailable`, `ReviewApiTest.templatesAndRulesUseTheirOwningHandlersAndReturnedContentStaysPrivate`, `ChunkReviewApiTest`, `ReviewApiTest.onlyApprovedRulesReachTheSafetyGateWithTheirVerifiedSource` |
| TC-17-05 | Rule chưa duyệt không được gửi sang AI; sau duyệt, chỉ phiên bản APPROVED/active/đã xác minh được gửi kèm nguồn. Phần thuật toán Safety Gate và hướng dẫn 115 qua giao diện được nghiệm thu trong luồng M1/M4 | `ReviewApiTest.onlyApprovedRulesReachTheSafetyGateWithTheirVerifiedSource`                                                                                                                                                                                                                    |
| TC-17-06 | Bộ lọc lý do/thời gian/trạng thái; opt-in hỏi–đáp; che thông tin liên hệ cả khi nhập vào lý do; không lộ ID người gửi/phiên/tin nhắn                                                                          | `FeedbackApiTest.reasonTimeAndStatusCombineWithInclusiveFromAndExclusiveTo`, `FeedbackApiTest.readResponsesMaskContactsAndExposeOnlyTheOptInSnapshot`, `FeedbackApiTest.aContactTypedAsTheReasonIsMaskedWhenListedAndWhenResolved`                                                            |
| TC-17-07 | Xử lý phản hồi cần note, không ghi đè ghi chú người gửi; audit và trạng thái cùng transaction; gửi lại/đồng thời không xử lý lần hai                                                                          | `FeedbackApiTest` (gồm các ca audit/state rollback và concurrent resolution)                                                                                                                                                                                                                  |
| TC-17-08 | Lưu/đọc/lọc kết luận, nhóm lỗi, ghi chú, nguồn; actor/thời điểm do server ghi. PASS không tạo quyết định công khai bất kỳ nội dung nào                                                                        | `AgentCheckApiTest`, `ReviewApiTest.passingAManualAgentCheckDoesNotPublishAnyPendingContent`                                                                                                                                                                                                  |
| TC-17-09 | User/Admin không có quyền review bị từ chối; ghi cần CSRF; cookie cũ mất quyền ngay sau thu hồi role, cả danh sách/chi tiết/POST kiểm định                                                                    | `ReviewApiTest.privateReadsAndWritesRequireReviewPermissionAndWritesNeedCsrf`, `FeedbackApiTest`, `AgentCheckApiTest.detailReadsAndPreviouslyIssuedCookiesRespectTheCurrentReviewPermission`                                                                                                  |
| TC-17-10 | Danh sách rỗng có tổng/phân trang nhất quán, không tạo dữ liệu thay thế                                                                                                                                       | `ReviewApiTest.emptyAndVeryLargeOffsetsHaveConsistentTotalsAndDoNotScanForever`, `FeedbackApiTest.emptyAndLargeOffsetsHaveConsistentMetadata`, `AgentCheckApiTest.optionalFieldsDefaultAndTheListFiltersAndPaginates`                                                                         |

Các dòng trên là kết quả phần backend, không điền thay cột KQ của test giao diện. Giao diện Quản trị nội dung thuộc #124; nghiệm thu trình duyệt chạy khi màn hình nối API đã có.

## Chốt contract feedback

Phase 5 giữ PATCH `{status: "RESOLVED", note: "..."}` theo đặc tả luồng B và contract đã triển khai. Chuyên gia ghi nguyên nhân cùng hành động trong note; trường `reason` là lý do do người gửi cung cấp. Phạm vi hiện tại dùng ghi chú hành động, chưa yêu cầu một danh mục phân loại feedback có cấu trúc. `errorCategory` vẫn thuộc kiểm định agent. Nếu cần lọc/thống kê feedback theo nhóm lỗi, cần yêu cầu và contract riêng trước khi thay đổi API.

## Chạy lại

```powershell
mvn -f backend/pom.xml "-Dtest=ReviewApiTest,AgentCheckApiTest,ChunkReviewApiTest,FeedbackApiTest" test
mvn -f backend/pom.xml verify
npm run check
docker compose --profile full up -d --build backend
docker compose --profile full ps
```

Mỗi test database được tạo riêng và dùng fixture tổng hợp. Docker build/start giữ volume hiện tại; không cần xóa database hoặc đưa tài khoản/bí mật vào báo cáo. Khi IDE tự biên dịch vào `backend/target`, nên chạy Maven trong bản sao riêng như lần nghiệm thu này.

## Phần nghiệm thu tiếp theo

- #124: thao tác hàng đợi, modal chi tiết, kiểm định và phản hồi trên giao diện; hiển thị lỗi/rỗng/thời gian theo tài liệu UI.
- Bộ câu hỏi và kết luận chuyên môn về câu trả lời agent: thống nhất theo công việc đánh giá AI của nhóm. Các câu `[TEST]` ở đây chỉ là input kiểm tra API; giá trị PASS trong fixture không phải chứng nhận một mô hình hoặc bộ dữ liệu đạt yêu cầu an toàn.
- Dữ liệu M7 thật/nạp dữ liệu vẫn theo #50; test backend không tự duyệt hoặc bật eligibility cho dữ liệu thật.
