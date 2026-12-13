import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { TemplateActivity, TemplateDraft } from '@health/contracts';
import {
  createAuthoringTemplate,
  updateAuthoringTemplate,
  submitAuthoringTemplate,
  type TemplateDraftInput,
} from './authoring-api';
import { DraftSaveSession } from './authoring-mutations';
import { authoringListHref, authoringTemplateHref } from './authoring-navigation';
import { authoringStatusLabels } from './authoring-state';
import {
  emptyTemplateFields,
  templateError,
  templateFields,
  templateGoals,
  validateTemplate,
  type TemplateErrors,
  type TemplateFields,
} from './template-editor';

type TextField = Exclude<keyof TemplateFields, 'activities' | 'requiresProfile'>;
export function TemplateDraftForm({
  template,
  onSaved,
  onSubmitted,
}: {
  template?: TemplateDraft;
  onSaved: (template: TemplateDraft) => void;
  onSubmitted?: (template: TemplateDraft) => void;
}) {
  const [fields, setFields] = useState(() =>
    template ? templateFields(template) : emptyTemplateFields(),
  );
  const [errors, setErrors] = useState<TemplateErrors>({});
  const [failure, setFailure] = useState<ReturnType<typeof templateError> | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailure, setSubmitFailure] = useState(false);
  const session = useRef(new DraftSaveSession<TemplateDraft, TemplateDraftInput>(template?.id));
  const request = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  const blocked =
    failure?.status === 401 ||
    failure?.status === 404 ||
    failure?.code === 'ACCESS_DENIED' ||
    failure?.code === 'CONTENT_CHANGED' ||
    failure?.code === 'CONTENT_NOT_EDITABLE' ||
    failure?.code === 'CONTENT_NOT_SUBMITTABLE';
  function errorFor(key: string) {
    return (
      errors[key] && (
        <p id={`template-${key}-error`} className="article-field-error">
          {errors[key]}
        </p>
      )
    );
  }
  function field(key: TextField, label: string, maxLength: number, multiline = false) {
    const props = {
      id: `template-${key}`,
      name: key,
      value: fields[key],
      maxLength: key === 'notSuitableFor' || key === 'excludedAllergens' ? undefined : maxLength,
      disabled: saving,
      'aria-invalid': !!errors[key],
      'aria-describedby': errors[key] ? `template-${key}-error` : undefined,
      'aria-required': label.endsWith('*'),
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setFields((current) => ({ ...current, [key]: event.target.value })),
    };
    return (
      <div className="article-draft-field">
        <label htmlFor={props.id}>{label}</label>
        {multiline ? (
          <textarea {...props} rows={2} />
        ) : (
          <input
            {...props}
            type="text"
            inputMode={key === 'durationDays' ? 'numeric' : 'text'}
            placeholder={key === 'sourceUpdatedAt' ? 'dd/mm/yyyy' : 'Nhập thông tin'}
          />
        )}
        {errorFor(key)}
      </div>
    );
  }
  function changeActivity(index: number, key: keyof TemplateActivity, value: string) {
    setFields((current) => ({
      ...current,
      activities: current.activities.map((activity, i) =>
        i === index ? { ...activity, [key]: value } : activity,
      ),
    }));
  }
  return (
    <>
      <div className="authoring-heading">
        <a className="article-back" href={authoringListHref}>
          ← Về danh sách
        </a>
        <h1>{template ? 'Sửa mẫu kế hoạch' : 'Tạo mẫu kế hoạch'}</h1>
        <p>{template?.title ?? 'Nhập nội dung và nguồn tham khảo.'}</p>
      </div>
      <div className="article-status-row">
        <span className="article-status-badge">
          {template ? authoringStatusLabels[template.reviewStatus] : 'Nháp'}
        </span>
        <p>Chỉ phiên bản đã đáp ứng điều kiện phê duyệt mới được công khai hoặc sử dụng.</p>
      </div>
      <form
        ref={form}
        className="article-draft-form"
        noValidate
        aria-busy={saving}
        onSubmit={async (event) => {
          event.preventDefault();
          if (request.current || blocked) return;
          const validation = validateTemplate(fields, template);
          setErrors(validation.errors);
          if (Object.keys(validation.errors).length) {
            requestAnimationFrame(() =>
              form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
            );
            return;
          }
          const controller = new AbortController();
          const submit =
            (event.nativeEvent as SubmitEvent).submitter?.getAttribute('data-intent') === 'submit';
          request.current = controller;
          setSaving(true);
          setFailure(null);
          try {
            const result = await session.current.run(
              validation.input,
              submit,
              {
                save: (id, input, signal) =>
                  id
                    ? updateAuthoringTemplate(id, input, signal)
                    : createAuthoringTemplate(input, signal),
                submit: submitAuthoringTemplate,
              },
              controller.signal,
              (stage) => setSubmitting(stage === 'submit'),
            );
            if (!controller.signal.aborted) (submit && onSubmitted ? onSubmitted : onSaved)(result);
          } catch (error) {
            if (!controller.signal.aborted) {
              setFailure(templateError(error));
              setSubmitFailure(session.current.stage === 'submit');
            }
          } finally {
            if (!controller.signal.aborted) {
              request.current = null;
              setSaving(false);
            }
          }
        }}
      >
        <div className="article-draft-card">
          <div className="article-field-row">
            {field('title', 'Tiêu đề *', 300)}
            <div className="article-draft-field">
              <label htmlFor="template-goal">Mục tiêu *</label>
              <select
                id="template-goal"
                value={fields.goal}
                disabled={saving}
                aria-invalid={!!errors.goal}
                aria-describedby={errors.goal ? 'template-goal-error' : undefined}
                onChange={(event) =>
                  setFields((current) => ({ ...current, goal: event.target.value }))
                }
              >
                <option value="">Chọn mục tiêu</option>
                {Object.entries(templateGoals).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              {errorFor('goal')}
            </div>
          </div>
          {field('summary', 'Tóm tắt (không bắt buộc)', 3000, true)}
          {field('durationDays', 'Thời lượng (ngày) *', 3)}
          <fieldset
            className="template-activities"
            aria-describedby={errors.activities ? 'template-activities-error' : undefined}
          >
            <legend>Hoạt động * (1–100)</legend>
            {fields.activities.map((activity, index) => (
              <fieldset key={index} className="template-activity">
                <legend>Hoạt động {index + 1}</legend>
                {(['title', 'description'] as const).map((key) => {
                  const errorKey = `activity-${index}-${key}`,
                    id = `template-${errorKey}`;
                  const props = {
                    id,
                    value: activity[key] ?? '',
                    disabled: saving,
                    maxLength: key === 'title' ? 300 : 2000,
                    'aria-invalid': !!errors[errorKey],
                    'aria-describedby': errors[errorKey] ? `${id}-error` : undefined,
                    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                      changeActivity(index, key, event.target.value),
                  };
                  return (
                    <div key={key} className="article-draft-field">
                      <label htmlFor={id}>
                        {key === 'title' ? 'Tên hoạt động *' : 'Mô tả hoạt động (không bắt buộc)'}
                      </label>
                      {key === 'description' ? (
                        <textarea {...props} rows={2} />
                      ) : (
                        <input {...props} type="text" />
                      )}
                      {errorFor(errorKey)}
                    </div>
                  );
                })}
                {errors[`activity-${index}-id`] && (
                  <p className="article-field-error" role="alert">
                    Hoạt động này không hợp lệ. Hãy bỏ và thêm lại hoạt động.
                  </p>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setFields((current) => ({
                      ...current,
                      activities: current.activities.filter((_, i) => i !== index),
                    }));
                    setErrors({});
                  }}
                >
                  Bỏ hoạt động {index + 1}
                </button>
              </fieldset>
            ))}
            {errorFor('activities')}
            <button
              type="button"
              aria-invalid={!!errors.activities}
              disabled={saving || fields.activities.length >= 100}
              onClick={() => {
                setFields((current) => ({
                  ...current,
                  activities: [...current.activities, { id: crypto.randomUUID(), title: '' }],
                }));
                setErrors({});
              }}
            >
              Thêm hoạt động
            </button>
          </fieldset>
          <div className="article-field-row">
            {field('notSuitableFor', 'Đối tượng không phù hợp (mỗi dòng một mục)', 15000, true)}
            {field('excludedAllergens', 'Dị ứng cần loại trừ (mỗi dòng một mục)', 15000, true)}
          </div>
          <label className="template-checkbox">
            <input
              type="checkbox"
              checked={fields.requiresProfile}
              disabled={saving}
              onChange={(event) =>
                setFields((current) => ({ ...current, requiresProfile: event.target.checked }))
              }
            />
            Yêu cầu hồ sơ sức khỏe
          </label>
          {field('applicability', 'Điều kiện áp dụng *', 3000, true)}
          {field('advisory', 'Lời nhắc hỏi ý kiến nhân viên y tế *', 3000, true)}
          <div className="article-field-row">
            {field('sourceName', 'Tên nguồn *', 200)}
            {field('sourceUrl', 'Liên kết nguồn *', 2000)}
          </div>
          {field('sourceUpdatedAt', 'Ngày cập nhật nguồn (không bắt buộc)', 10)}
          {field('copyrightNotes', 'Ghi chú bản quyền (không bắt buộc)', 3000, true)}
          <p className="article-field-hint">
            * Trường bắt buộc. Ngày xác minh do quy trình phê duyệt ghi nhận.
          </p>
        </div>
        {Object.keys(errors).length > 0 && (
          <p role="alert" className="article-field-error">
            Vui lòng kiểm tra các trường được đánh dấu.
          </p>
        )}
        {failure && (
          <div className="article-save-error" role="alert">
            <strong>
              {submitFailure ? 'Chưa gửi được để duyệt' : 'Chưa lưu được mẫu kế hoạch'}
            </strong>
            {submitFailure && <p>Bản nháp đã được lưu. Nội dung bạn nhập vẫn được giữ.</p>}
            <p>{failure.message}</p>
            {failure.requestId && <p>Mã yêu cầu: {failure.requestId}</p>}
            {failure.status === 401 && <a href="#login">Đăng nhập lại</a>}
            {session.current.id && (
              <a className="article-back" href={authoringTemplateHref(session.current.id)}>
                Xem bản hiện tại
              </a>
            )}
          </div>
        )}
        <div className="article-draft-actions">
          <button type="submit" disabled={saving || blocked}>
            {saving && !submitting ? 'Đang lưu nháp…' : 'Lưu nháp'}
          </button>
          <button
            className="authoring-primary"
            type="submit"
            data-intent="submit"
            disabled={saving || blocked}
          >
            {saving && submitting ? 'Đang gửi duyệt…' : 'Gửi duyệt'}
          </button>
          {template && (
            <a className="article-back" href={authoringTemplateHref(template.id)}>
              Hủy chỉnh sửa
            </a>
          )}
        </div>
        {saving && (
          <p role="status">
            {submitting
              ? 'Đang gửi duyệt. Vui lòng chờ máy chủ xác nhận.'
              : 'Đang lưu nháp. Vui lòng chờ máy chủ xác nhận.'}
          </p>
        )}
      </form>
    </>
  );
}
