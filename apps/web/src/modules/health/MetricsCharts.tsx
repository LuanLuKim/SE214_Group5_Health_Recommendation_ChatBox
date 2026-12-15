import { useEffect, useRef, useState, type RefObject } from 'react';
import type { HealthMetricPoint } from '@health/contracts';
import { formatDecimal, formatMetric, niceRange } from './metrics-format';
import { axisTicks, columnPath, formatDate, labelledIndexes, shortDate } from './statistics-format';

/**
 * UC-05 charts, drawn as plain SVG like the UC-19 charts. The x axis holds every day of the window;
 * a day without a record is simply empty. Each chart has a text summary and `MetricsTable` carries
 * the same numbers, so nothing depends on seeing the drawing.
 */

const HEIGHT = 240;
const PAD = { top: 16, right: 16, bottom: 30, left: 46 };
const plotHeight = HEIGHT - PAD.top - PAD.bottom;
const baseline = PAD.top + plotHeight;
const MIN_WIDTH = 280;

/**
 * The drawing is as wide as its box, so text keeps its real size on a phone instead of shrinking
 * with the picture. Falls back to 640 until the box has been measured.
 */
function useChartWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(Math.max(MIN_WIDTH, Math.floor(element.clientWidth)));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

interface ChartProps {
  points: HealthMetricPoint[];
  dates: string[];
  unit: string;
}

function XAxis({
  dates,
  width,
  slotCentre,
}: {
  dates: string[];
  width: number;
  slotCentre: (index: number) => number;
}) {
  return (
    <>
      {labelledIndexes(dates.length, width < 420 ? 4 : 7).map((index) => (
        <text
          key={index}
          className="mt-axis"
          x={slotCentre(index)}
          y={HEIGHT - 8}
          textAnchor="middle"
        >
          {shortDate(dates[index]!)}
        </text>
      ))}
    </>
  );
}

function EmptyNote({ width }: { width: number }) {
  return (
    <text className="mt-empty" x={width / 2} y={PAD.top + plotHeight / 2} textAnchor="middle">
      Chưa có dữ liệu
    </text>
  );
}

export function WeightChart({ points, dates, unit }: ChartProps) {
  const [boxRef, width] = useChartWidth();
  const plotWidth = width - PAD.left - PAD.right;
  const dayIndex = new Map(dates.map((date, index) => [date, index]));
  const records = points.flatMap((point) =>
    point.weightKg !== null && dayIndex.has(point.date)
      ? [{ date: point.date, index: dayIndex.get(point.date)!, value: point.weightKg }]
      : [],
  );
  const values = records.map((record) => record.value);
  const range =
    records.length > 0
      ? niceRange(Math.min(...values), Math.max(...values))
      : { lo: 50, hi: 90, ticks: [50, 60, 70, 80, 90] };
  const x = (index: number) =>
    PAD.left + (dates.length <= 1 ? plotWidth / 2 : (index * plotWidth) / (dates.length - 1));
  const y = (value: number) => baseline - ((value - range.lo) / (range.hi - range.lo)) * plotHeight;
  const path = records
    .map((record, order) => `${order === 0 ? 'M' : 'L'}${x(record.index)},${y(record.value)}`)
    .join(' ');
  const label =
    records.length > 0
      ? `Cân nặng theo ngày, ${records.length} lần ghi, từ ${formatDecimal(Math.min(...values))} đến ${formatDecimal(Math.max(...values))} ${unit}. Xem số liệu từng ngày ở dạng bảng.`
      : 'Cân nặng theo ngày, chưa có dữ liệu.';

  return (
    <figure className="mt-chart">
      <figcaption>
        Cân nặng <span>({unit})</span>
      </figcaption>
      <div ref={boxRef}>
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={label}>
          {range.ticks.map((tick) => (
            <g key={tick}>
              <line
                className="mt-grid"
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
              />
              <text
                className="mt-axis"
                x={PAD.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {formatDecimal(tick)}
              </text>
            </g>
          ))}
          {records.length > 1 && <path className="mt-line" d={path} />}
          {records.map((record) => (
            <circle
              key={record.date}
              className="mt-dot"
              cx={x(record.index)}
              cy={y(record.value)}
              r={4}
            >
              <title>{`${formatDate(record.date)}: ${formatMetric(record.value, unit)}`}</title>
            </circle>
          ))}
          <XAxis dates={dates} width={width} slotCentre={x} />
          {records.length === 0 && <EmptyNote width={width} />}
        </svg>
      </div>
    </figure>
  );
}

export function SleepChart({ points, dates, unit }: ChartProps) {
  const [boxRef, width] = useChartWidth();
  const plotWidth = width - PAD.left - PAD.right;
  const dayIndex = new Map(dates.map((date, index) => [date, index]));
  const records = points.flatMap((point) =>
    point.sleepHours !== null && dayIndex.has(point.date)
      ? [{ date: point.date, index: dayIndex.get(point.date)!, value: point.sleepHours }]
      : [],
  );
  const values = records.map((record) => record.value);
  const ticks = axisTicks(Math.max(8, ...values));
  const top = ticks[ticks.length - 1]!;
  const slot = plotWidth / Math.max(1, dates.length);
  const barWidth = Math.max(2, Math.min(24, slot - 4));
  const y = (value: number) => (value / top) * plotHeight;
  const label =
    records.length > 0
      ? `Giờ ngủ theo ngày, ${records.length} lần ghi, từ ${formatDecimal(Math.min(...values))} đến ${formatDecimal(Math.max(...values))} ${unit}. Xem số liệu từng ngày ở dạng bảng.`
      : 'Giờ ngủ theo ngày, chưa có dữ liệu.';

  return (
    <figure className="mt-chart">
      <figcaption>
        Giờ ngủ <span>({unit})</span>
      </figcaption>
      <div ref={boxRef}>
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={label}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                className="mt-grid"
                x1={PAD.left}
                x2={width - PAD.right}
                y1={baseline - y(tick)}
                y2={baseline - y(tick)}
              />
              <text
                className="mt-axis"
                x={PAD.left - 8}
                y={baseline - y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {formatDecimal(tick)}
              </text>
            </g>
          ))}
          {records.map((record) => (
            <path
              key={record.date}
              className="mt-bar"
              d={columnPath(
                PAD.left + record.index * slot + (slot - barWidth) / 2,
                barWidth,
                baseline,
                y(record.value),
              )}
            >
              <title>{`${formatDate(record.date)}: ${formatMetric(record.value, unit)}`}</title>
            </path>
          ))}
          <XAxis
            dates={dates}
            width={width}
            slotCentre={(index) => PAD.left + index * slot + slot / 2}
          />
          {records.length === 0 && <EmptyNote width={width} />}
        </svg>
      </div>
    </figure>
  );
}

/** The same numbers as the charts, one row per recorded day. */
export function MetricsTable({
  points,
  units,
}: {
  points: HealthMetricPoint[];
  units: { weightKg: string; sleepHours: string };
}) {
  if (points.length === 0) return null;
  return (
    <details className="mt-table-details">
      <summary>Xem số liệu từng ngày dạng bảng</summary>
      <div className="mt-table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Ngày</th>
              <th scope="col">Cân nặng ({units.weightKg})</th>
              <th scope="col">Giờ ngủ ({units.sleepHours})</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.date}>
                <th scope="row">{formatDate(point.date)}</th>
                <td>{point.weightKg === null ? '—' : formatDecimal(point.weightKg)}</td>
                <td>{point.sleepHours === null ? '—' : formatDecimal(point.sleepHours)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
