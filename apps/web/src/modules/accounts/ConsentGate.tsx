import { useEffect, useState } from 'react';
import checkIcon from '../../assets/check.svg';
import {
  acceptCurrentTerms,
  ApiError,
  getCurrentTerms,
  type RegistrationConsent,
  type TermsDocument,
} from '../../lib/api';
import './auth-flow.css';

type ConsentValues = {
  adultConfirmed: boolean;
  termsAccepted: boolean;
  nonDiagnosticAcknowledged: boolean;
};

function ConsentCheck({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className={`consent-gate-check${checked ? ' is-checked' : ''}`}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span className="consent-gate-checkbox" aria-hidden="true">
        {checked && <img src={checkIcon} alt="" />}
      </span>
      <label className="consent-gate-label" htmlFor={id}>
        <span className="consent-gate-label-title">{label}</span>
        <span className="consent-gate-label-description">{description}</span>
      </label>
    </div>
  );
}

type ConsentGateProps =
  | {
      mode: 'session';
      onClose: () => void;
      onAccepted: (termsVersion: string) => void;
    }
  | {
      mode: 'oauth-signup';
      onClose: () => void;
      onConsentReady: (consent: RegistrationConsent) => Promise<void>;
    };

export default function ConsentGate(props: ConsentGateProps) {
  const { onClose } = props;
  const [terms, setTerms] = useState<TermsDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [showTerms, setShowTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [consent, setConsent] = useState<ConsentValues>({
    adultConfirmed: false,
    termsAccepted: false,
    nonDiagnosticAcknowledged: false,
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getCurrentTerms(controller.signal)
      .then(({ data }) => setTerms(data))
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof ApiError
              ? requestError.message
              : 'Không thể tải điều khoản hiện hành. Vui lòng thử lại.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!submitting && event.key === 'Escape') {
        if (showTerms) setShowTerms(false);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showTerms, onClose, submitting]);

  function update(field: keyof ConsentValues, value: boolean) {
    setConsent((current) => ({ ...current, [field]: value }));
  }

  async function submit() {
    if (
      !terms ||
      loading ||
      !consent.adultConfirmed ||
      !consent.termsAccepted ||
      !consent.nonDiagnosticAcknowledged
    ) {
      return;
    }
    setError('');
    setSubmitting(true);
    const acceptedConsent: RegistrationConsent = {
      termsAccepted: true,
      healthDataProcessingAccepted: true,
      nonDiagnosticAcknowledged: true,
      adultConfirmed: true,
      termsVersion: terms.version,
    };
    try {
      if (props.mode === 'oauth-signup') {
        await props.onConsentReady(acceptedConsent);
      } else {
        await acceptCurrentTerms(acceptedConsent);
        props.onAccepted(terms.version);
      }
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Không thể lưu xác nhận điều khoản. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const canAccept =
    Boolean(terms) &&
    !loading &&
    !submitting &&
    consent.adultConfirmed &&
    consent.termsAccepted &&
    consent.nonDiagnosticAcknowledged;

  return (
    <div className="consent-gate-overlay">
      <section
        className="consent-gate-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-gate-title"
        aria-describedby="consent-gate-description"
      >
        <div className="consent-gate-heading">
          <span className="consent-gate-mark" aria-hidden="true">
            ✓
          </span>
          <div>
            <p className="consent-gate-eyebrow">
              {props.mode === 'oauth-signup' ? 'HOÀN TẤT ĐĂNG KÝ' : 'ĐIỀU KHOẢN TÀI KHOẢN'}
            </p>
            <h2 id="consent-gate-title">
              {props.mode === 'oauth-signup'
                ? 'Xác nhận trước khi tạo tài khoản'
                : 'Xác nhận điều khoản hiện hành'}
            </h2>
          </div>
        </div>
        <p id="consent-gate-description">
          {props.mode === 'oauth-signup'
            ? 'Vui lòng xem điều khoản và xác nhận các mục bên dưới để hoàn tất đăng ký an toàn.'
            : 'Vui lòng xem và xác nhận điều khoản dịch vụ cùng chính sách xử lý dữ liệu sức khỏe để tiếp tục.'}
        </p>
        <button
          className="consent-gate-document-link"
          type="button"
          disabled={!terms}
          onClick={() => setShowTerms(true)}
        >
          <span className="consent-gate-document-icon" aria-hidden="true" />
          <span className="consent-gate-document-copy">
            <span>{terms ? 'Điều khoản dịch vụ' : 'Đang tải điều khoản hiện hành…'}</span>
            {terms && <small>Phiên bản {terms.version} · Xem nội dung đầy đủ</small>}
          </span>
          <span className="consent-gate-document-arrow" aria-hidden="true">
            →
          </span>
        </button>
        {terms && (
          <div className="consent-gate-checks">
            <ConsentCheck
              id="consent-gate-adult"
              label="Tôi đã đủ 18 tuổi"
              description="Dịch vụ dành cho người dùng từ 18 tuổi trở lên."
              checked={consent.adultConfirmed}
              onChange={(value) => update('adultConfirmed', value)}
            />
            <ConsentCheck
              id="consent-gate-terms"
              label="Tôi đồng ý với điều khoản và chính sách dữ liệu"
              description="Bao gồm việc xử lý dữ liệu sức khỏe cá nhân theo chính sách hiện hành."
              checked={consent.termsAccepted}
              onChange={(value) => update('termsAccepted', value)}
            />
            <ConsentCheck
              id="consent-gate-nondiagnostic"
              label="Tôi hiểu giới hạn của trợ lý AI"
              description="Thông tin từ trợ lý không thay thế chẩn đoán hoặc tư vấn y khoa."
              checked={consent.nonDiagnosticAcknowledged}
              onChange={(value) => update('nonDiagnosticAcknowledged', value)}
            />
          </div>
        )}
        {loading && (
          <p className="auth-status" role="status">
            Đang tải điều khoản…
          </p>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}{' '}
            {!terms && (
              <button
                className="auth-inline-button"
                type="button"
                onClick={() => setReload((value) => value + 1)}
              >
                Thử lại
              </button>
            )}
          </p>
        )}
        <div className="consent-gate-actions">
          <button
            className="auth-secondary-button"
            type="button"
            disabled={submitting}
            onClick={onClose}
          >
            Để sau
          </button>
          <button
            className="auth-submit"
            type="button"
            disabled={!canAccept}
            onClick={() => void submit()}
          >
            {submitting
              ? 'Đang lưu…'
              : props.mode === 'oauth-signup'
                ? 'Đồng ý và tạo tài khoản'
                : 'Đồng ý và tiếp tục'}
          </button>
        </div>
      </section>
      {showTerms && terms && (
        <div className="auth-terms-overlay">
          <section
            className="auth-terms-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="current-terms-title"
          >
            <div className="auth-terms-header">
              <p>ĐIỀU KHOẢN HIỆN HÀNH · {terms.version}</p>
              <button type="button" onClick={() => setShowTerms(false)}>
                Đóng
              </button>
            </div>
            <h2 id="current-terms-title">{terms.title}</h2>
            <p className="auth-terms-version">
              Có hiệu lực từ{' '}
              {new Intl.DateTimeFormat('vi-VN').format(new Date(`${terms.effectiveDate}T00:00:00`))}
            </p>
            <div className="auth-terms-sections">
              {terms.sections.map((section) => (
                <article key={section.heading}>
                  <h3>{section.heading}</h3>
                  <p>{section.content}</p>
                </article>
              ))}
            </div>
            <p className="auth-terms-notice">{terms.notice}</p>
          </section>
        </div>
      )}
    </div>
  );
}
