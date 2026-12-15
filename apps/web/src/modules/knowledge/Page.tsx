import { useEffect, useState } from 'react';
import { ArticleSearch } from './ArticleSearch';
import { FacilitySearch } from './FacilitySearch';
import { CustomerHeader } from '../../components/CustomerHeader';
import { facilityIdFromHash } from './facility-navigation';
import { knowledgeRoute } from './navigation';

function currentRoute() {
  const hash = typeof window === 'undefined' ? '' : window.location.hash;
  return { ...knowledgeRoute(hash), facilityId: facilityIdFromHash(hash) };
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
    <div className="knowledge-page">
      <CustomerHeader active={route.tab} />
      <main id="main-content" className="knowledge-main" tabIndex={-1}>
        {route.tab === 'facilities' ? (
          <FacilitySearch facilityId={route.facilityId} />
        ) : (
          <ArticleSearch articleId={route.articleId} />
        )}
      </main>
    </div>
  );
}
