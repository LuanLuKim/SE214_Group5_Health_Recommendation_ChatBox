import healthPlusIcon from '../../assets/health-plus.svg';

export function AuthBrand() {
  return (
    <div className="auth-brand" aria-label="Sức khỏe AI">
      <span className="auth-brand-mark">
        <img src={healthPlusIcon} alt="" />
      </span>
      <span>Sức khỏe AI</span>
    </div>
  );
}
