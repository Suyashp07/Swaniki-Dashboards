interface RadialGaugeProps {
  label: string;
  used: number | null;
  limit: number | null;
  size?: number;
  accent?: 'cyan' | 'emerald' | 'indigo' | 'amber';
}

const ACCENT_STROKES = {
  cyan: '#22d3ee',
  emerald: '#34d399',
  indigo: '#818cf8',
  amber: '#fbbf24',
};

export function RadialGauge({
  label,
  used,
  limit,
  size = 112,
  accent = 'cyan',
}: RadialGaugeProps) {
  const hasData = used !== null && limit !== null && limit > 0;
  const pct = hasData ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const strokeColor =
    !hasData
      ? 'rgba(148, 163, 184, 0.25)'
      : pct >= 85
        ? '#f43f5e'
        : pct >= 70
          ? '#fbbf24'
          : ACCENT_STROKES[accent];

  return (
    <div className="flex flex-col items-center justify-center gap-2.5">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(30, 41, 59, 0.85)"
            strokeWidth={strokeWidth}
          />
          {hasData ? (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 700ms ease',
                filter: `drop-shadow(0 0 8px ${strokeColor}66)`,
              }}
            />
          ) : (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="rgba(148, 163, 184, 0.28)"
              strokeWidth={strokeWidth}
              strokeDasharray="5 6"
            />
          )}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {hasData ? (
            <span className="text-lg font-semibold text-white">{pct}%</span>
          ) : (
            <span className="text-[11px] font-medium text-slate-500">Awaiting</span>
          )}
        </div>
      </div>
      <span className="text-xs font-medium tracking-wide text-slate-300">{label}</span>
    </div>
  );
}
