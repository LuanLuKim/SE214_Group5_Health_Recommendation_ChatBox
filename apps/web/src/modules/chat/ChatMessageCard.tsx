import type { SourceReference } from '@health/contracts';
import { ChatFeedbackPanel } from './ChatFeedbackPanel';
import {
  describeSafetyFallbackGuidance,
  formatDateDdMmYyyy,
  formatMissingFieldLabel,
  formatSpecialtyLabel,
} from './chat-state';
import type { ChatAssistantTurn, ChatTurn } from './chat-types';

function isSafeExternalUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.hostname.endsWith('.invalid')
    );
  } catch {
    return false;
  }
}

// Keep the exact output_checker notice, but render it only once outside the answer.
const notice =
  'Lưu ý: Thông tin này chỉ mang tính tham khảo và hỗ trợ giáo dục sức khỏe chung, ' +
  'không thay thế cho chẩn đoán hoặc chỉ định điều trị của bác sĩ chuyên khoa.';
const suffix = '\n\n---\n' + notice;

export function AssistantAnswer({ text, sources }: { text: string; sources: SourceReference[] }) {
  const hasNotice = text.endsWith(suffix);
  const answer = hasNotice ? text.slice(0, -suffix.length) : text;
  return (
    <>
      <div className="chat-body-text">
        {answer.split(/(\[\d+\])/).map((part, index) => {
          if (index % 2 === 0) return part;
          const source = sources[Number(part.slice(1, -1)) - 1];
          if (!source || !isSafeExternalUrl(source.url)) return part;
          return (
            <a
              className="chat-citation"
              key={index}
              href={source.url}
              target="_blank"
              rel="noreferrer"
              aria-label={'Nguồn ' + part + ' ' + source.name + ' (mở thẻ mới)'}
            >
              {part}
            </a>
          );
        })}
      </div>
      <div className="chat-disclaimer">
        {hasNotice ? notice : 'Thông tin chỉ để tham khảo và không thay thế tư vấn của nhân viên y tế.'}
      </div>
    </>
  );
}

function CitationsCard({ sources }: { sources: SourceReference[] }) {
  if (sources.length === 0) return null;
  return (
    <section className="chat-card chat-card-white" aria-label="Nguồn tham khảo">
      <div className="chat-card-title">Nguồn tham khảo</div>
      <ul className="chat-source-list">
        {sources.map((src, idx) => {
          const verifiedLabel = formatDateDdMmYyyy(src.verifiedAt);
          return (
            <li key={`${src.id}-${idx}`} className="chat-source-item">
              <div className="chat-source-name">
                [{idx + 1}]{' '}
                {isSafeExternalUrl(src.url) ? (
                  <a href={src.url} target="_blank" rel="noreferrer">
                    {src.name}
                  </a>
                ) : (
                  <span>{src.name}</span>
                )}
              </div>
              {verifiedLabel && <div className="chat-source-meta">Đã xác minh ngày {verifiedLabel}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SafetyFacilitiesList({ turn }: { turn: ChatAssistantTurn }) {
  const facilities = turn.safety?.facilities ?? [];
  if (facilities.length === 0) return null;
  return (
    <ul className="chat-facility-list">
      {facilities.map((facility) => (
        <li key={facility.id} className="chat-facility-item">
          <strong>{facility.name}</strong>
          {facility.address ? <span> · {facility.address}</span> : null}
        </li>
      ))}
    </ul>
  );
}

export function ChatWelcomeCard() {
  return (
    <section className="chat-card chat-card-mint chat-welcome-card" aria-label="Bắt đầu hội thoại">
      <h2>Bạn muốn hỏi gì về sức khỏe?</h2>
      <p>Nhập câu hỏi hoặc mô tả tình trạng bằng tiếng Việt.</p>
    </section>
  );
}

export function ChatTurnItem({
  turn,
  onRetry,
  onRecheckConsent,
  onReloadSession,
  onStartNewSession,
}: {
  turn: ChatTurn;
  onRetry?: (() => void) | undefined;
  onRecheckConsent?: (() => void) | undefined;
  onReloadSession?: (() => void) | undefined;
  onStartNewSession?: (() => void) | undefined;
}) {
  if (turn.role === 'user') {
    return (
      <div className="chat-user-row">
        <article
          className="chat-card chat-card-mint chat-user-bubble"
          aria-label="Tin nhắn của bạn"
        >
          <div className="chat-meta">Bạn · {turn.timestamp}</div>
          <div className="chat-body-text">{turn.text}</div>
        </article>
      </div>
    );
  }

  if (turn.kind === 'sending') {
    return (
      <article className="chat-card chat-card-mint" role="status" aria-live="polite">
        <div className="chat-status-title">Đang gửi tin nhắn</div>
        <p className="chat-status-body">Tin nhắn đang chờ hệ thống tiếp nhận.</p>
      </article>
    );
  }

  if (turn.kind === 'streaming_pending') {
    return (
      <article className="chat-card chat-card-mint" role="status" aria-live="polite">
        <div className="chat-status-title">Đang chuẩn bị câu trả lời</div>
        <p className="chat-status-body">Trợ lý đang xử lý câu hỏi và kiểm tra nguồn phù hợp.</p>
      </article>
    );
  }

  if (turn.kind === 'streaming_checked') {
    return (
      <article className="chat-card chat-card-white" aria-live="polite">
        <div className="chat-meta">Trợ lý Sức khỏe AI · Đang trả lời</div>
        <div className="chat-body-text">
          {turn.text}{' '}
          <span className="chat-streaming-note">Phần còn lại đang được kiểm tra...</span>
        </div>
      </article>
    );
  }

  if (turn.kind === 'emergency') {
    return (
      <div className="chat-assistant-stack">
        <article className="chat-card chat-card-danger" role="alert">
          <div className="chat-danger-title">Cấp cứu ngay</div>
          <p className="chat-body-text">Gọi 115 hoặc đến cơ sở y tế gần nhất ngay.</p>
          <SafetyFacilitiesList turn={turn} />
        </article>
        <p className="chat-ended-note">Lượt tư vấn đã kết thúc.</p>
      </div>
    );
  }

  if (turn.kind === 'error') {
    return (
      <div className="chat-assistant-stack">
        {turn.safety &&
          (() => {
            const safetyGuidance = describeSafetyFallbackGuidance(turn.safety);
            const safetySpecialties =
              turn.specialties.length > 0 ? turn.specialties : (turn.safety.specialtyIds ?? []);
            const cardTone =
              turn.safety.status === 'EVALUATED' && turn.safety.careLevel === 'SEEK_CARE_SOON'
                ? 'chat-card-warning'
                : 'chat-card-mint';
            return (
              <section className={`chat-card ${cardTone}`} aria-label="Hướng dẫn từ Safety Gate">
                <div className="chat-card-title">
                  {safetyGuidance.label
                    ? `Hướng dẫn từ Safety Gate · ${safetyGuidance.label}`
                    : 'Hướng dẫn từ Safety Gate'}
                </div>
                <p className="chat-body-text">{safetyGuidance.guidance}</p>
                {safetySpecialties.length > 0 && (
                  <p className="chat-body-text">
                    <strong>Gợi ý chuyên khoa:</strong>{' '}
                    {safetySpecialties.map(formatSpecialtyLabel).join(', ')}
                  </p>
                )}
                <SafetyFacilitiesList turn={turn} />
              </section>
            );
          })()}

        <article className="chat-card chat-card-danger" role="alert">
          <div className="chat-danger-title">
            {turn.errorTitle || 'Dịch vụ AI đang tạm thời gián đoạn'}
          </div>
          {(() => {
            const canRetry = turn.canRetry !== false;
            const retryHint = canRetry
              ? 'Tin nhắn của bạn vẫn hiển thị. Chọn Thử lại để tiếp tục.'
              : '';
            const detail =
              turn.errorMessage &&
              (!canRetry || turn.errorMessage !== 'Dịch vụ AI đang tạm thời gián đoạn.')
                ? turn.errorMessage
                : '';
            const bodyText = [detail, retryHint].filter(Boolean).join(' ');
            return bodyText ? <p className="chat-body-text">{bodyText}</p> : null;
          })()}
          {(turn.errorCode || turn.errorRequestId) && (
            <div className="chat-source-meta">
              {[
                turn.errorCode ? `Mã lỗi: ${turn.errorCode}` : null,
                turn.errorRequestId ? `Mã yêu cầu: ${turn.errorRequestId}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
          {turn.errorActionType === 'recheck-consent' ? (
            <div className="chat-retry-wrap">
              <button type="button" className="chat-primary-button" onClick={onRecheckConsent}>
                {turn.errorActionLabel || 'Xác nhận điều khoản'}
              </button>
            </div>
          ) : turn.errorActionType === 'retry-expired' ? (
            (onReloadSession || onStartNewSession) && (
              <div className="chat-retry-wrap chat-action-group">
                {onReloadSession && (
                  <button type="button" className="chat-primary-button" onClick={onReloadSession}>
                    Tải lại lịch sử phiên
                  </button>
                )}
                {onStartNewSession && (
                  <button
                    type="button"
                    className={onReloadSession ? 'chat-secondary-button' : 'chat-primary-button'}
                    onClick={onStartNewSession}
                  >
                    Cuộc trò chuyện mới
                  </button>
                )}
              </div>
            )
          ) : turn.errorActionHref && turn.errorActionLabel ? (
            <div className="chat-retry-wrap">
              <a className="chat-primary-button chat-action-link" href={turn.errorActionHref}>
                {turn.errorActionLabel}
              </a>
            </div>
          ) : (
            turn.canRetry !== false &&
            onRetry && (
              <div className="chat-retry-wrap">
                <button type="button" className="chat-primary-button" onClick={onRetry}>
                  Thử lại
                </button>
              </div>
            )
          )}
        </article>
      </div>
    );
  }

  if (turn.kind === 'blocked') {
    return (
      <article className="chat-card chat-card-warning" role="status">
        <div className="chat-card-title">Câu trả lời đã bị chặn</div>
        <p className="chat-body-text">
          Phản hồi chưa đáp ứng yêu cầu an toàn. Bạn có thể đặt câu hỏi khác về thông tin sức khỏe
          tham khảo.
        </p>
      </article>
    );
  }

  if (turn.kind === 'no_source') {
    return (
      <article className="chat-card chat-card-mint" role="status">
        <div className="chat-card-title">Chưa tìm thấy nguồn phù hợp</div>
        <p className="chat-body-text">
          Trợ lý chưa tìm thấy tài liệu đã duyệt phù hợp. Bạn có thể diễn đạt cụ thể hơn hoặc xem
          mục{' '}
          <a className="chat-inline-link" href="#knowledge">
            Kiến thức
          </a>
          .
        </p>
      </article>
    );
  }

  if (turn.kind === 'clarify') {
    return (
      <div className="chat-assistant-stack">
        <article className="chat-card chat-card-white">
          <div className="chat-meta">Trợ lý Sức khỏe AI · Cần thêm thông tin</div>
          <div className="chat-body-text">{turn.text}</div>
        </article>
        {turn.missingFields.length > 0 && (
          <div className="chat-clarify-fields">
            {turn.missingFields
              .map((field) => `${formatMissingFieldLabel(field)} · Chưa biết`)
              .join(' · ')}
          </div>
        )}
      </div>
    );
  }

  // Completed turn
  return (
    <div className="chat-assistant-stack">
      <article className="chat-card chat-card-white">
        <div className="chat-meta">Trợ lý Sức khỏe AI · {turn.timestamp}</div>
        <AssistantAnswer text={turn.text} sources={turn.sources} />
      </article>

      <CitationsCard sources={turn.sources} />

      {turn.specialties.length > 0 && (
        <section className="chat-card chat-card-mint" aria-label="Gợi ý chuyên khoa">
          <div className="chat-card-title">Gợi ý chuyên khoa</div>
          <div className="chat-body-text">
            {turn.specialties.map(formatSpecialtyLabel).join(', ')}
          </div>
        </section>
      )}

      <SafetyFacilitiesList turn={turn} />

      <ChatFeedbackPanel
        messageId={turn.assistantMessageId}
        onRecheckConsent={onRecheckConsent}
      />
    </div>
  );
}
