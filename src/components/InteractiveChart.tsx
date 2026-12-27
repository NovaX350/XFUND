import React, { useEffect, useId, useRef, useState } from 'react';
import { ChartPoint } from '../types';

interface InteractiveChartProps {
  points: ChartPoint[];
  positive: boolean;
  baselineValue?: number;
  height?: number;
  showGrid?: boolean;
  onHoverPoint?: (point: ChartPoint | null) => void;
}

export const InteractiveChart: React.FC<InteractiveChartProps> = ({
  points,
  positive,
  baselineValue,
  height = 200,
  showGrid = true,
  onHoverPoint,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId().replace(/:/g, '');

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const nextW = Math.floor(el.getBoundingClientRect().width);
      if (nextW > 40) setWidth(nextW);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!points || points.length < 2) {
    return (
      <div
        ref={containerRef}
        style={{ height }}
        className="w-full flex items-center justify-center rounded-xl border border-dashed border-[#222222] text-xs font-mono text-[#64748B]"
      >
        AWAITING TELEMETRY POINTS
      </div>
    );
  }

  const values = points.map((p) => p.price);
  const allValues =
    typeof baselineValue === 'number' && Number.isFinite(baselineValue)
      ? [...values, baselineValue]
      : values;
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const pad = (rawMax - rawMin) * 0.1 || rawMax * 0.02 || 1;
  const minVal = rawMin - pad;
  const maxVal = rawMax + pad;
  const span = maxVal - minVal || 1;

  const padTop = 10;
  const padBottom = 10;
  const plotH = height - padTop - padBottom;

  const coords = points.map((p, i) => ({
    x: (i / (points.length - 1)) * width,
    y: padTop + (1 - (p.price - minVal) / span) * plotH,
    point: p,
  }));

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(2)},${c.y.toFixed(2)}`)
    .join(' ');
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;

  const baselineY =
    typeof baselineValue === 'number' && Number.isFinite(baselineValue)
      ? padTop + (1 - (baselineValue - minVal) / span) * plotH
      : null;

  const accent = positive ? '#34D399' : '#F87171';
  const accentSoft = positive ? '#059669' : '#DC2626';

  const handlePointer = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const ratio = relX / (rect.width || 1);
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIdx(idx);
    onHoverPoint?.(points[idx]);
  };

  const handleLeave = () => {
    setHoverIdx(null);
    onHoverPoint?.(null);
  };

  const active = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];
  const showDot = active && hoverIdx !== null;

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="relative w-full select-none touch-none cursor-crosshair"
      onPointerMove={(e) => handlePointer(e.clientX)}
      onPointerDown={(e) => handlePointer(e.clientX)}
      onPointerLeave={handleLeave}
      onPointerCancel={handleLeave}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full overflow-visible"
        role="img"
        aria-label="Interactive price telemetry chart"
      >
        <defs>
          <linearGradient id={`area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.26" />
            <stop offset="55%" stopColor={accentSoft} stopOpacity="0.08" />
            <stop offset="100%" stopColor={accentSoft} stopOpacity="0.0" />
          </linearGradient>
          <filter id={`glow-${gradId}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {showGrid &&
          [0.2, 0.5, 0.8].map((ratio) => {
            const gy = padTop + ratio * plotH;
            return (
              <line
                key={ratio}
                x1={0}
                y1={gy}
                x2={width}
                y2={gy}
                stroke="#222222"
                strokeWidth="1"
                strokeOpacity="0.7"
                strokeDasharray="2 6"
              />
            );
          })}

        {baselineY !== null && baselineY >= 0 && baselineY <= height && (
          <line
            x1={0}
            y1={baselineY}
            x2={width}
            y2={baselineY}
            stroke="#404040"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        )}

        <path d={areaPath} fill={`url(#area-${gradId})`} />

        <path
          d={linePath}
          fill="none"
          stroke={accent}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {!showDot && active && (
          <>
            <circle cx={active.x} cy={active.y} r="6" fill={accent} fillOpacity="0.22" />
            <circle cx={active.x} cy={active.y} r="3" fill={accent} />
          </>
        )}

        {showDot && active && (
          <>
            <line
              x1={active.x}
              y1={0}
              x2={active.x}
              y2={height}
              stroke="#525252"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle cx={active.x} cy={active.y} r="7.5" fill={accent} fillOpacity="0.22" />
            <circle
              cx={active.x}
              cy={active.y}
              r="4"
              fill="#000000"
              stroke={accent}
              strokeWidth="2.2"
              filter={`url(#glow-${gradId})`}
            />
          </>
        )}
      </svg>
    </div>
  );
};
