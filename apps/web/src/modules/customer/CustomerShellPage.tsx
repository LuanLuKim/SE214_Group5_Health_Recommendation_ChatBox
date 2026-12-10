import { CustomerLayout } from './CustomerLayout';
import type { CustomerSection } from '../../components/CustomerHeader';

export default function CustomerShellPage({ active }: { active: CustomerSection }) {
  return (
    <CustomerLayout active={active}>
      <main id="main-content" className="customer-shell-main" tabIndex={-1} />
    </CustomerLayout>
  );
}
