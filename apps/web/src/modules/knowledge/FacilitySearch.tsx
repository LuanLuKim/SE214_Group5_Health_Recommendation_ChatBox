import { useState } from 'react';
import { FacilityList, LocationIcon } from './FacilityList';
import { FacilityDetail } from './FacilityDetail';
import { useFacilities } from './useFacilities';

export function FacilitySearch({ facilityId }: { facilityId?: string | undefined }) {
  const { state, dispatch } = useFacilities();
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [province, setProvince] = useState('');
  // Keep the search and dropdown choices while opening a facility and returning to the list.
  if (facilityId !== undefined) return <FacilityDetail key={facilityId} id={facilityId} />;
  return (
    <>
      <div className="knowledge-title">
        <p className="knowledge-breadcrumb">
          <a href="#overview">Trang chủ</a> / Cơ sở y tế
        </p>
        <div className="knowledge-title-row">
          <LocationIcon />
          <h1 id="heading-facilities">Tra cứu cơ sở y tế</h1>
        </div>
        <p>Tìm cơ sở trong danh mục theo tên, chuyên khoa hoặc tỉnh/thành phố.</p>
      </div>
      <form
        className="knowledge-search facility-search"
        aria-label="Tìm kiếm cơ sở y tế"
        onSubmit={(event) => {
          event.preventDefault();
          dispatch({ type: 'search', filters: { q: query.trim(), province, specialty } });
        }}
      >
        <div className="knowledge-keyword">
          <label htmlFor="facility-name">Tên cơ sở</label>
          <input
            id="facility-name"
            type="search"
            name="q"
            value={query}
            maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên cơ sở…"
          />
        </div>
        <div className="knowledge-topic-filter">
          <label htmlFor="facility-specialty" className="knowledge-sr-only">
            Chuyên khoa
          </label>
          <select
            id="facility-specialty"
            name="specialty"
            value={specialty}
            onChange={(event) => setSpecialty(event.target.value)}
          >
            <option value="">Chuyên khoa · Tất cả</option>
            {state.specialties.map((value) => (
              <option key={value} value={value}>
                Chuyên khoa · {value}
              </option>
            ))}
          </select>
        </div>
        <div className="knowledge-topic-filter">
          <label htmlFor="facility-province" className="knowledge-sr-only">
            Tỉnh/thành
          </label>
          <select
            id="facility-province"
            name="province"
            value={province}
            onChange={(event) => setProvince(event.target.value)}
          >
            <option value="">Tỉnh/thành · Tất cả</option>
            {state.provinces.map((value) => (
              <option key={value} value={value}>
                Tỉnh/thành · {value}
              </option>
            ))}
          </select>
        </div>
        <button className="knowledge-button" type="submit">
          Tìm kiếm
        </button>
      </form>
      <FacilityList state={state} dispatch={dispatch} />
    </>
  );
}
