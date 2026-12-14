import type { ChunkReviewContent, SafetyRule } from '@health/contracts';
import facts from '../../../../../../config/safety_facts.json';
import { careLevelLabels, reviewStatusLabels } from '../labels';
import { formatRuleDate, isHttpUrlWithoutCredentials } from '../rules';
import type { M1Detail } from './reviews';

const factNames = new Map(facts.map((fact) => [fact.id, fact.label_vi]));
const warnings = new Map([
  ['ui_leftover', 'Còn nội dung giao diện'],
  ['not_standalone', 'Đoạn thiếu ngữ cảnh'],
  ['unsafe_or_wrong', 'Có nguy cơ gây hiểu nhầm'],
  ['out_of_scope', 'Ngoài phạm vi'],
  ['stale_source', 'Nguồn quá hạn rà soát'],
  ['foreign_service', 'Dịch vụ nước ngoài'],
]);
const tagNames = new Map([
  ...warnings,
  ['emergency', 'Cấp cứu'],
  ['medication', 'Thuốc'],
  ['food_interaction', 'Tương tác với thực phẩm'],
  ['paediatric', 'Trẻ em'],
  ['vn_service', 'Dịch vụ tại Việt Nam'],
]);
const translationLabels: Record<NonNullable<ChunkReviewContent['translationStatus']>, string> = {
  pending: 'Chờ kiểm định',
  flagged: 'Cần kiểm tra',
  auto_verified: 'Đã kiểm tra tự động',
  reviewer_corrected: 'Đã hiệu đính',
};

function Tags({
  values,
  kind,
  empty = 'Không có',
}: {
  values: string[];
  kind?: 'fact' | 'tag';
  empty?: string;
}) {
  if (!values.length) return <span className="m1-muted">{empty}</span>;
  return (
    <ul className="m1-tags">
      {values.map((code, i) => {
        const label =
          kind === 'tag' ? tagNames.get(code) : kind === 'fact' ? factNames.get(code) : undefined;
        return (
          <li key={i} className={kind === 'tag' && warnings.has(code) ? 'm1-warning' : undefined}>
            {label && <span>{label}</span>}
            <code>{code}</code>
          </li>
        );
      })}
    </ul>
  );
}

export function RuleReviewContent({ rule }: { rule: SafetyRule }) {
  return (
    <>
      <div className="m1-level">
        <span>Mức cảnh báo</span>
        <span className={'care-badge care-' + rule.careLevel.toLowerCase().replaceAll('_', '-')}>
          {careLevelLabels[rule.careLevel].label}
        </span>
      </div>
      <h3>Điều kiện áp dụng</h3>
      <dl className="m1-fields">
        <dt>
          Tất cả dấu hiệu <code>all</code>
        </dt>
        <dd>
          <Tags values={rule.conditions.all} kind="fact" empty="Thiếu điều kiện bắt buộc" />
        </dd>
        <dt>
          Ít nhất một dấu hiệu <code>any</code>
        </dt>
        <dd>
          <Tags values={rule.conditions.any} kind="fact" empty="Không yêu cầu" />
        </dd>
        <dt>Trường bắt buộc</dt>
        <dd>
          <Tags values={rule.requiredFields} kind="fact" empty="Không yêu cầu" />
        </dd>
        <dt>Chuyên khoa</dt>
        <dd>
          <Tags values={rule.specialtyIds} empty="Chưa chỉ định" />
        </dd>
      </dl>
    </>
  );
}

export function ChunkReviewContentPanel({ chunk }: { chunk: ChunkReviewContent }) {
  const status = chunk.translationStatus;
  const needsReview = status === 'pending' || status === 'flagged';
  return (
    <>
      <dl className="m1-fields">
        <dt>Bài chứa đoạn</dt>
        <dd>
          {chunk.articleTitle}{' '}
          <span className="m1-pill">{reviewStatusLabels[chunk.articleReviewStatus]}</span>
        </dd>
        {chunk.headingPath.length > 0 && (
          <>
            <dt>Vị trí trong bài</dt>
            <dd>{chunk.headingPath.join(' › ')}</dd>
          </>
        )}
        <dt>Trạng thái dịch</dt>
        <dd>
          <span className={needsReview ? 'm1-pill m1-warning' : 'm1-pill'}>
            {status === null ? 'Gốc tiếng Việt' : translationLabels[status]}
          </span>
        </dd>
        <dt>Phạm vi và cảnh báo</dt>
        <dd>
          <Tags values={chunk.scopeTags} kind="tag" />
        </dd>
        <dt>Thẻ quy tắc</dt>
        <dd>
          <Tags values={chunk.ruleTags} kind="tag" />
        </dd>
      </dl>
      {needsReview && (
        <p className="m1-note">
          Bản dịch {status === 'flagged' ? 'cần kiểm tra' : 'đang chờ kiểm định'}. Trợ lý chưa thể
          truy xuất đoạn này dù chuyên gia duyệt nội dung.
        </p>
      )}
      <div className="m1-passages">
        {status !== null && (
          <section>
            <h3>Bản gốc</h3>
            <p>{chunk.originalText || 'Không có bản gốc để đối chiếu.'}</p>
          </section>
        )}
        <section>
          <h3>
            {status === null ? 'Nội dung gốc' : 'Bản dịch'} <code>{chunk.language}</code>
          </h3>
          <p lang={chunk.language}>{chunk.text}</p>
        </section>
      </div>
      <p className="m1-muted">Ngày lấy nguồn · {formatRuleDate(chunk.fetchedAt)}</p>
    </>
  );
}

/** Read-only UC-17 detail. The shared queue owns decisions and the snapshot version. */
export function M1ReviewDetail({ detail }: { detail: M1Detail }) {
  const { item } = detail;
  const isRule = detail.subjectType === 'RULE';
  const source = isRule ? detail.content.sourceName : item.sourceName;
  const url = detail.content.sourceUrl;
  return (
    <article className="m1-detail">
      <header>
        <div className="m1-detail-meta">
          <span className="m1-pill m1-pending">{reviewStatusLabels[item.reviewStatus]}</span>
          {item.isSynthetic && <span className="m1-pill">Dữ liệu thử</span>}
          <span>Cập nhật · {formatRuleDate(item.updatedAt)}</span>
        </div>
        <h2>{isRule ? detail.content.name : detail.content.heading?.trim() || item.title}</h2>
      </header>
      {detail.subjectType === 'RULE' ? (
        <RuleReviewContent rule={detail.content} />
      ) : (
        <ChunkReviewContentPanel chunk={detail.content} />
      )}
      <footer>
        <h3>Nguồn tham khảo</h3>
        {isHttpUrlWithoutCredentials(url) ? (
          <a href={url} target="_blank" rel="noopener noreferrer">
            {source || url} <span aria-hidden="true">↗</span>
            {source && <small>{url}</small>}
          </a>
        ) : (
          <p>{source || 'Chưa có tên nguồn'} · Liên kết nguồn không hợp lệ</p>
        )}
      </footer>
    </article>
  );
}
