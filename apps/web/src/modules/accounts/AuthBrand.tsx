import healthPlusIcon from '../../assets/health-plus.svg';

export function AuthBrand() {
  return (
    <a className="auth-brand" href="#welcome" aria-label="Sức khỏe AI · Trang chủ">
      <span className="auth-brand-mark">
        <img src={healthPlusIcon} alt="" />
      </span>
      <span>Sức khỏe AI</span>
    </a>
  );
}
