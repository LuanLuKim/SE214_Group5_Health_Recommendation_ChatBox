import type { LoadProblem } from './lifestyle-format';

/** Loading, sign-in, consent and error states shared by the M6 screens. Never a blank page (NFR-03). */
export function Loading({ label }: { label: string }) {
  return (
    <p className="ls-muted" role="status">
      {label}
    </p>
  );
}

export function Problem({
  problem,
  onRetry,
}: {
  problem: { kind: LoadProblem; message: string };
  onRetry?: () => void;
}) {
  return (
    <div className="ls-problem" role="alert">
      <p>{problem.message}</p>
      {problem.kind === 'consent' && (
        <a className="secondary-button" href="#accounts">
          Mở trang tài khoản
        </a>
      )}
      {problem.kind === 'error' && onRetry && (
        <button className="secondary-button" type="button" onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  );
}
