import { useEffect, useState } from 'react';
import { ArticleSearch } from './ArticleSearch';
import FacilitiesPage from './FacilitiesPage';
import { KnowledgeHeader } from './KnowledgeHeader';

function currentTab(): 'articles' | 'facilities' {
  if (typeof window === 'undefined') return 'articles';
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  return params.get('tab') === 'facilities' ? 'facilities' : 'articles';
}

export default function Page() {
  const [tab, setTab] = useState(currentTab);
  useEffect(() => {
    const onHashChange = () => setTab(currentTab());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <div className="knowledge-page">
      <KnowledgeHeader active={tab} />
      <main id="main-content" className="knowledge-main" tabIndex={-1}>
        {tab === 'facilities' ? <FacilitiesPage /> : <ArticleSearch />}
      </main>
    </div>
  );
}
