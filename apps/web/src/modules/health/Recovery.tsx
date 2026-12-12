import { recoveryFor } from './profile-form';

/**
 * What to do after a 401 (session gone) or a consent 403: a link to the right screen once it exists,
 * the honest "not in this version yet" guidance until then, and always a way to try again.
 */
export function Recovery({
  kind,
  onRetry,
  disabled = false,
}: {
  kind: 'login' | 'consent';
  onRetry: () => void;
  disabled?: boolean;
}) {
  const recovery = recoveryFor(kind);
  return (
    <div className="rc-recovery">
      <p>{recovery.guidance}</p>
      <div className="rc-actions">
        {recovery.href && (
          <a className="secondary-button" href={recovery.href}>
            {recovery.linkLabel}
          </a>
        )}
        <button className="secondary-button" type="button" disabled={disabled} onClick={onRetry}>
          Thử lại
        </button>
      </div>
    </div>
  );
}
