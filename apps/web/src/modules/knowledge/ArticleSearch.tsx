import { useState } from 'react';
import { ArticleList, BookIcon } from './ArticleList';
import { useArticles } from './useArticles';

export function ArticleSearch() {
  const { state, dispatch } = useArticles();
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');

  return (
    <>
      <div className="knowledge-title">
        <p className="knowledge-breadcrumb">
          <a href="#overview">Trang chủ</a> / Kiến thức
        </p>
        <div className="knowledge-title-row">
          <BookIcon />
          <h1 id="heading-knowledge">Kiến thức sức khỏe</h1>
        </div>
        <p>Tìm và đọc bài viết sức khỏe đã được duyệt.</p>
      </div>
      <form
        className="knowledge-search"
        aria-label="Tìm kiếm kiến thức sức khỏe"
        onSubmit={(event) => {
          event.preventDefault();
          dispatch({ type: 'search', q: query.trim(), topic });
        }}
      >
        <div className="knowledge-keyword">
          <label htmlFor="article-keyword">Từ khóa</label>
          <input
            id="article-keyword"
            name="q"
            type="search"
            maxLength={200}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên bài hoặc từ khóa…"
          />
        </div>
        <div className="knowledge-topic-filter">
          <label className="knowledge-sr-only" htmlFor="article-topic">
            Chủ đề
          </label>
          <select
            id="article-topic"
            name="topic"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
          >
            <option value="">Chủ đề · Tất cả</option>
            {state.topics.map((name) => (
              <option key={name} value={name}>
                Chủ đề · {name}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="knowledge-button">
          Tìm kiếm
        </button>
      </form>
      <ArticleList state={state} dispatch={dispatch} />
    </>
  );
}
