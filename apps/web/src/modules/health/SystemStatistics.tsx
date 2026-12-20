import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../lib/api';
import {
  getStatistics,
  type MetricKey,
  type StatisticsDay,
  type SystemStatistics as Stats,
} from './statistics-api';
import {
  axisTicks,
  columnPath,
  formatCount,
  formatDate,
  isoDaysAgo,
  labelledIndexes,
  parseFilterDate,
  shortDate,
} from './statistics-format';

// A native date input formats its visible text using the browser locale, even on a Vietnamese page.
function DateFilter({
  label,
  value,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const iso = parseFilterDate(value);
  return (
    <div className="st-date">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        placeholder="dd/mm/yyyy"
        inputMode="numeric"
        aria-invalid={invalid}
        aria-describedby={invalid ? 'st-date-error' : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          if (iso) onChange(formatDate(iso));
        }}
      />
      <input
        ref={picker}
        className="st-calendar"
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={iso ?? ''}
        onChange={(event) => onChange(formatDate(event.target.value))}
      />
      <button
        type="button"
        aria-label={`Mở lịch ${label}`}
        onClick={() => {
          const field = picker.current;
          if (field?.showPicker) field.showPicker();
          else field?.click();
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 2v6m10-6v6M3 11h18" />
        </svg>
      </button>
    </div>
  );
}

const PRESETS = [7, 30, 90] as const;

type Load =
  | { status: 'loading' }
  | { status: 'ready'; stats: Stats }
  | { status: 'failed'; message: string; retry: boolean };

function describe(error: unknown): { message: string; retry: boolean } {
  if (error instanceof ApiError && error.status === 401)
    return {
      message: 'Bạn cần đăng nhập bằng tài khoản Quản trị viên để xem thống kê.',
      retry: false,
    };
  if (error instanceof ApiError && error.status === 403)
    return { message: 'Bạn không có quyền xem thống kê hệ thống.', retry: false };
  if (error instanceof ApiError) return { message: error.message, retry: error.status >= 500 };
  return { message: 'Không kết nối được máy chủ. Vui lòng thử lại.', retry: true };
}

/** Whether the range on screen is "the last `days` days", read from what the server returned. */
function isPreset(range: { from: string; to: string } | null, days: number) {
  return range !== null && range.from === isoDaysAgo(days - 1) && range.to === isoDaysAgo(0);
}

/** UC-19: admin-only charts of new accounts, visits and chatbot interactions per day. */
export function SystemStatistics() {
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const [draft, setDraft] = useState(() => ({
    from: formatDate(isoDaysAgo(29)),
    to: formatDate(isoDaysAgo(0)),
  }));
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ status: 'loading' });
    getStatistics(range, controller.signal)
      .then((result) => {
        setLoad({ status: 'ready', stats: result.data });
        setDraft({ from: formatDate(result.data.from), to: formatDate(result.data.to) });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // A2: the server also rejects ranges that are too wide; show it next to the date fields.
        if (error instanceof ApiError && error.code === 'HEALTH_STATS_RANGE_INVALID') {
          setRangeError(error.message);
          setLoad({
            status: 'failed',
            message: 'Chọn lại khoảng thời gian rồi bấm Xem thống kê.',
            retry: false,
          });
        } else setLoad({ status: 'failed', ...describe(error) });
      });
    return () => controller.abort();
  }, [range, reload]);

  const shown = load.status === 'ready' ? { from: load.stats.from, to: load.stats.to } : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.from || !draft.to) return setRangeError('Chọn đủ ngày bắt đầu và ngày kết thúc.');
    const from = parseFilterDate(draft.from);
    const to = parseFilterDate(draft.to);
    if (!from || !to) return setRangeError('Nhập ngày hợp lệ theo định dạng dd/mm/yyyy.');
    if (from > to) return setRangeError('Ngày bắt đầu không được sau ngày kết thúc.');
    setRangeError(null);
    setRange({ from, to });
  }

  function preset(days: number) {
    setRangeError(null);
    setRange({ from: isoDaysAgo(days - 1), to: isoDaysAgo(0) });
  }

  return (
    <section className="st-root" aria-labelledby="st-title">
      <h2 id="st-title">Thống kê hệ thống</h2>
      <p className="st-muted">
        Chỉ gồm số đếm tổng hợp theo ngày. Không có thông tin người dùng, nội dung hội thoại hay dữ
        liệu sức khỏe.
      </p>

      <form className="st-filters" onSubmit={submit} noValidate>
        <div className="segmented" role="group" aria-label="Khoảng thời gian nhanh">
          {PRESETS.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={isPreset(shown, days)}
              onClick={() => preset(days)}
            >
              {days} ngày gần nhất
            </button>
          ))}
        </div>
        {(['from', 'to'] as const).map((key) => (
          <DateFilter
            key={key}
            label={key === 'from' ? 'Từ ngày' : 'Đến ngày'}
            value={draft[key]}
            invalid={Boolean(rangeError)}
            onChange={(value) => {
              setDraft((current) => ({ ...current, [key]: value }));
              setRangeError(null);
            }}
          />
        ))}
        <button className="primary-button" type="submit">
          Xem thống kê
        </button>
      </form>
      {rangeError && (
        <p className="st-error" id="st-date-error" role="alert">
          {rangeError}
        </p>
      )}

      {load.status === 'loading' && (
        <p className="st-muted" role="status">
          Đang tổng hợp số liệu…
        </p>
      )}
      {load.status === 'failed' && (
        <div className="st-problem" role="alert">
          <p>{load.message}</p>
          {load.retry && (
            <button
              className="secondary-button"
              type="button"
              onClick={() => setReload((value) => value + 1)}
            >
              Thử lại
            </button>
          )}
        </div>
      )}
      {load.status === 'ready' && <Report stats={load.stats} />}
    </section>
  );
}

function Report({ stats }: { stats: Stats }) {
  return (
    <div className="st-report">
      <p className="st-range">
        Từ <strong>{formatDate(stats.from)}</strong> đến <strong>{formatDate(stats.to)}</strong> (
        {stats.series.length} ngày, múi giờ {stats.timezone})
      </p>
      {!stats.hasData && (
        <p className="st-note" role="status">
          {stats.message ?? 'Không có dữ liệu trong khoảng thời gian đã chọn.'}
        </p>
      )}
      <div className="st-tiles">
        {stats.metrics.map((metric) => (
          <div key={metric.key} className="st-tile">
            <span>{metric.label}</span>
            <strong>{formatCount(stats.totals[metric.key], true)}</strong>
            <small>{metric.unit}</small>
          </div>
        ))}
      </div>
      <div className="st-charts">
        {stats.metrics.map((metric) => (
          <ColumnChart
            key={metric.key}
            metric={metric.key}
            label={metric.label}
            unit={metric.unit}
            series={stats.series}
          />
        ))}
      </div>
      <details className="st-table">
        <summary>Xem dạng bảng</summary>
        <div className="st-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Ngày</th>
                {stats.metrics.map((metric) => (
                  <th key={metric.key} scope="col">
                    {metric.label} ({metric.unit})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stats.series.map((day) => (
                <tr key={day.date}>
                  <td>{formatDate(day.date)}</td>
                  {stats.metrics.map((metric) => (
                    <td key={metric.key}>{formatCount(day[metric.key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

const WIDTH = 960;
const HEIGHT = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 44 };

function ColumnChart({
  metric,
  label,
  unit,
  series,
}: {
  metric: MetricKey;
  label: string;
  unit: string;
  series: StatisticsDay[];
}) {
  const [active, setActive] = useState<number | null>(null);
  const values = series.map((day) => day[metric]);
  const ticks = axisTicks(Math.max(0, ...values));
  const top = ticks[ticks.length - 1]!;
  const plotWidth = WIDTH - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const baseline = PAD.top + plotHeight;
  const slot = plotWidth / Math.max(1, series.length);
  const barWidth = Math.max(1, Math.min(24, slot - 2));
  const y = (value: number) => (value / top) * plotHeight;
  const compact = top >= 10_000;
  const total = values.reduce((sum, value) => sum + value, 0);
  const hovered = active === null ? null : series[active];

  return (
    <figure className="st-chart">
      <figcaption>
        {label} <span>({unit})</span>
      </figcaption>
      <div className="st-plot" onMouseLeave={() => setActive(null)}>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`${label} theo ngày, tổng ${formatCount(total)} ${unit}. Xem số liệu từng ngày ở dạng bảng.`}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                className="st-grid"
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={baseline - y(tick)}
                y2={baseline - y(tick)}
              />
              <text
                className="st-axis"
                x={PAD.left - 8}
                y={baseline - y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {formatCount(tick, compact)}
              </text>
            </g>
          ))}
          {series.map((day, index) => {
            const x = PAD.left + index * slot + (slot - barWidth) / 2;
            return (
              <g key={day.date}>
                <path
                  className={active === index ? 'st-bar st-bar-active' : 'st-bar'}
                  d={columnPath(x, barWidth, baseline, y(day[metric]))}
                />
                <rect
                  className="st-hit"
                  x={PAD.left + index * slot}
                  y={PAD.top}
                  width={slot}
                  height={plotHeight}
                  onMouseEnter={() => setActive(index)}
                />
              </g>
            );
          })}
          {labelledIndexes(series.length).map((index) => (
            <text
              key={index}
              className="st-axis"
              x={PAD.left + index * slot + slot / 2}
              y={HEIGHT - 8}
              textAnchor="middle"
            >
              {shortDate(series[index]!.date)}
            </text>
          ))}
        </svg>
        {hovered && active !== null && (
          <div
            className="st-tooltip"
            role="status"
            style={{ left: `${((PAD.left + active * slot + slot / 2) / WIDTH) * 100}%` }}
          >
            <span>{formatDate(hovered.date)}</span>
            <strong>
              {formatCount(hovered[metric])} {unit}
            </strong>
          </div>
        )}
      </div>
    </figure>
  );
}
