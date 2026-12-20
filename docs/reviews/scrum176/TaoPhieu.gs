// Tạo một bản nháp riêng tư trong Drive. Không xuất bản hoặc gửi lời mời.
// https://developers.google.com/apps-script/reference/forms/form-app
function taoPhieuSUS() {
  const props = PropertiesService.getUserProperties();
  const old = props.getProperty('SE214_SUS_V1');
  if (old) {
    console.log(FormApp.openById(old).getEditUrl());
    return;
  }
  const form = FormApp.create('Trợ lý Sức khỏe AI · Trải nghiệm sử dụng', false);
  props.setProperty('SE214_SUS_V1', form.getId());
  form.setDescription('Bạn vừa dùng thử ứng dụng Trợ lý Sức khỏe AI. Hãy đánh giá trải nghiệm chung của bạn với ứng dụng. Chọn một mức cho mỗi nhận định theo ấn tượng đầu tiên. Không có câu trả lời đúng hay sai.\n\n1 Hoàn toàn không đồng ý · 2 Không đồng ý · 3 Trung lập · 4 Đồng ý · 5 Hoàn toàn đồng ý')
    .setCollectEmail(false).setPublishingSummary(false).setShuffleQuestions(false)
    .setLimitOneResponsePerUser(false).setAllowResponseEdits(false)
    .setShowLinkToRespondAgain(false).setConfirmationMessage('Cảm ơn bạn đã tham gia. Bạn có thể trả thiết bị cho người điều phối.');
  form.addListItem().setTitle('Mã được cấp').setChoiceValues(['P01','P02','P03','P04','P05']).setRequired(true);
  const questions = [
  "Tôi muốn dùng ứng dụng này thường xuyên.",
  "Tôi thấy ứng dụng này phức tạp hơn mức cần thiết.",
  "Tôi thấy ứng dụng này dễ sử dụng.",
  "Tôi nghĩ mình cần người có chuyên môn kỹ thuật hỗ trợ để có thể dùng ứng dụng này.",
  "Tôi thấy các chức năng trong ứng dụng này phối hợp tốt với nhau.",
  "Tôi thấy có quá nhiều điểm thiếu nhất quán trong ứng dụng này.",
  "Tôi nghĩ phần lớn mọi người sẽ học cách dùng ứng dụng này rất nhanh.",
  "Tôi thấy việc thao tác trên ứng dụng này rất rườm rà.",
  "Tôi cảm thấy rất tự tin khi dùng ứng dụng này.",
  "Tôi phải học nhiều thứ mới có thể bắt đầu dùng ứng dụng này."
];
  questions.forEach((q,i) => form.addScaleItem().setTitle('Q'+(i+1)+' · '+q)
    .setBounds(1,5).setLabels('Hoàn toàn không đồng ý','Hoàn toàn đồng ý').setRequired(true));
  if (form.getItems().length !== 11 || form.collectsEmail() || form.isPublishingSummary() || form.getShuffleQuestions()) {
    throw new Error('Kiểm tra lại cấu hình biểu mẫu trước khi sử dụng.');
  }
  console.log(form.getEditUrl());
}
