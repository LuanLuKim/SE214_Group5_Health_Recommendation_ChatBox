import { useEffect, useState } from 'react';
import { ArticleSearch } from './ArticleSearch';
import FacilitiesPage from './FacilitiesPage';
import { knowledgeRoute } from './navigation';
import { CustomerLayout } from '../customer/CustomerLayout';

function currentRoute() {
  return knowledgeRoute(typeof window === 'undefined' ? '' : window.location.hash);
}

export default function Page() {
  const [route, setRoute] = useState(currentRoute);
  useEffect(() => {
    const onHashChange = () => {
      setRoute(currentRoute());
      document.getElementById('main-content')?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <CustomerLayout active={route.tab}>
      <main id="main-content" className="knowledge-main" tabIndex={-1}>
        {route.tab === 'facilities' ? (
          <FacilitiesPage />
        ) : (
          <ArticleSearch articleId={route.articleId} />
        )}
      </main>
    </CustomerLayout>
  );
}
