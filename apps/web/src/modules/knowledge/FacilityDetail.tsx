import { LocationIcon, verifiedDate } from './FacilityList';
import { useFacility, type FacilityDetailState } from './useFacility';

const directoryHref = '#knowledge?tab=facilities';

export function facilityExternalHref(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function PublicLink({ value, label = value }: { value: string; label?: string }) {
  const href = facilityExternalHref(value);
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  ) : (
    <>{label.trim() || 'Chưa có trong danh mục'}</>
  );
}

export function FacilityDetailView({
  state,
  retry,
}: {
  state: FacilityDetailState;
  retry: () => void;
}) {
  const facility = state.status === 'ready' ? state.response.data : undefined;
  const isFixture =
    facility &&
    ((state.status === 'ready' && state.response.meta?.status === 'SYNTHETIC_DATA') ||
      facility.name.includes('[TEST]'));

  return (
    <section className="knowledge-detail facility-detail" aria-labelledby="heading-facilities">
      <a href={directoryHref} className="knowledge-back">
        ← Về danh mục cơ sở y tế
      </a>
      <div className="knowledge-title">
        <p className="knowledge-breadcrumb">
          <a href="#overview">Trang chủ</a> / <a href={directoryHref}>Cơ sở y tế</a>
        </p>
        <div className="knowledge-title-row">
          <LocationIcon />
          <h1 id="heading-facilities">{facility?.name ?? 'Cơ sở y tế'}</h1>
        </div>
        {isFixture && <p>Dữ liệu thử nghiệm tổng hợp · [TEST]</p>}
      </div>
      {facility ? (
        <div className="knowledge-detail-columns">
          <article
            className="knowledge-content facility-information"
            aria-labelledby="facility-info-heading"
          >
            <h2 id="facility-info-heading">Thông tin cơ sở</h2>
            <dl>
              <div>
                <dt>Chuyên khoa</dt>
                <dd>{facility.specialties.join(', ') || 'Chưa có trong danh mục'}</dd>
              </div>
              <div>
                <dt>Địa chỉ</dt>
                <dd>{facility.address.trim() || 'Chưa có trong danh mục'}</dd>
              </div>
              <div>
                <dt>Website / liên hệ công khai</dt>
                <dd>
                  <PublicLink value={facility.officialUrl} />
                </dd>
              </div>
            </dl>
          </article>
          <aside
            className="knowledge-source facility-verification"
            aria-labelledby="facility-source-heading"
          >
            <h2 id="facility-source-heading">Xác minh</h2>
            <dl>
              <div>
                <dt>Nguồn</dt>
                <dd>
                  <PublicLink value={facility.source.url} label={facility.source.name} />
                </dd>
              </div>
              <div>
                <dt>Ngày xác minh</dt>
                <dd>
                  <time dateTime={facility.source.verifiedAt}>
                    {verifiedDate(facility.source.verifiedAt)}
                  </time>
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      ) : state.status === 'loading' ? (
        <div className="knowledge-state knowledge-detail-state" role="status">
          <h2>Đang tải thông tin…</h2>
          <p>Đang mở cơ sở y tế bạn đã chọn.</p>
          <div className="knowledge-skeleton" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      ) : state.status === 'not-found' ? (
        <div className="knowledge-state knowledge-state-error knowledge-detail-state" role="alert">
          <h2>Không tìm thấy cơ sở y tế</h2>
          <p>Cơ sở không tồn tại hoặc không còn được công bố trong danh mục.</p>
          <a href={directoryHref} className="knowledge-button">
            Về danh mục
          </a>
        </div>
      ) : (
        <div className="knowledge-state knowledge-state-error knowledge-detail-state" role="alert">
          <h2>Chưa tải được thông tin cơ sở</h2>
          <p>Bạn có thể thử lại hoặc quay về danh mục cơ sở y tế.</p>
          <button type="button" className="knowledge-button" onClick={retry}>
            Thử lại
          </button>
        </div>
      )}
    </section>
  );
}

export function FacilityDetail({ id }: { id: string }) {
  const { state, retry } = useFacility(id);
  return <FacilityDetailView state={state} retry={retry} />;
}
