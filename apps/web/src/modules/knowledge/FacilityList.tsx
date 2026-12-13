import type { Dispatch } from 'react';
import type { FacilityListAction, FacilityListState } from './facility-list-state';
import { facilityHref } from './facility-navigation';

const locationIcon = new URL('./assets/location.svg', import.meta.url).href;
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function verifiedDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Chưa có ngày xác minh' : dateFormat.format(date);
}

export function LocationIcon() {
  return (
    <span className="facility-icon" aria-hidden="true">
      <img src={locationIcon} alt="" width={24} height={24} />
    </span>
  );
}

export function FacilityList({
  state,
  dispatch,
}: {
  state: FacilityListState;
  dispatch: Dispatch<FacilityListAction>;
}) {
  const hasFixtures =
    state.meta?.status === 'SYNTHETIC_DATA' ||
    state.facilities.some((item) => item.name.includes('[TEST]'));
  return (
    <section
      className="knowledge-results facility-results"
      aria-label="Kết quả tra cứu cơ sở y tế"
      aria-busy={state.status === 'loading'}
    >
      <div aria-live="polite" aria-atomic="true">
        {state.status === 'loading' ? (
          <div className="knowledge-state" role="status">
            <h2>Đang tải kết quả…</h2>
            <p>Đang tìm thông tin phù hợp với lựa chọn của bạn.</p>
            <div className="knowledge-skeleton" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : state.status === 'error' ? (
          <div className="knowledge-state knowledge-state-error" role="alert">
            <h2>Chưa tải được danh mục cơ sở</h2>
            <p>Từ khóa và bộ lọc vẫn được giữ. Bạn có thể thử lại.</p>
            <button
              type="button"
              className="knowledge-button"
              onClick={() => dispatch({ type: 'retry' })}
            >
              Thử lại
            </button>
          </div>
        ) : state.facilities.length === 0 ? (
          <div className="knowledge-state" role="status">
            <h2>Không tìm thấy cơ sở phù hợp</h2>
            <p>Thử đổi tên cơ sở, chuyên khoa hoặc tỉnh/thành phố.</p>
          </div>
        ) : (
          <h2>Cơ sở trong danh mục</h2>
        )}
      </div>
      {state.status === 'ready' && state.facilities.length > 0 && (
        <>
          {hasFixtures && (
            <p className="knowledge-fixture-note">
              {state.meta?.status === 'SYNTHETIC_DATA'
                ? 'Dữ liệu thử nghiệm tổng hợp, không phải thông tin cơ sở y tế thật.'
                : 'Cơ sở có nhãn [TEST] là dữ liệu thử nghiệm, không phải thông tin cơ sở y tế thật.'}
            </p>
          )}
          <ul className="facility-list">
            {state.facilities.map((facility) => (
              <li key={facility.id}>
                <article className="facility-card">
                  <LocationIcon />
                  <div className="facility-card-info">
                    <h3>{facility.name}</h3>
                    <p className="facility-card-area">
                      {[facility.specialties.join(', '), facility.province]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="facility-card-verification">
                      Ngày xác minh ·{' '}
                      <time dateTime={facility.source.verifiedAt}>
                        {verifiedDate(facility.source.verifiedAt)}
                      </time>
                    </p>
                  </div>
                  <a
                    href={facilityHref(facility.id)}
                    className="knowledge-read-more"
                    aria-label={`Xem chi tiết ${facility.name}`}
                  >
                    Xem chi tiết →
                  </a>
                </article>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
