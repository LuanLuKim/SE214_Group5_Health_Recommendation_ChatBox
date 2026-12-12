export function ArticleDataLabel({
  title,
  status,
  isSynthetic,
}: {
  title: string;
  status: string | undefined;
  isSynthetic: boolean;
}) {
  const isFixture = isSynthetic || status === 'SYNTHETIC_DATA' || title.includes('[TEST]');
  if (!isFixture && status !== 'DATABASE_RESULTS') return null;

  return (
    <p className="knowledge-data-label">
      {isFixture ? 'Dữ liệu thử nghiệm tổng hợp · [TEST]' : 'Bài viết đã duyệt'}
    </p>
  );
}
