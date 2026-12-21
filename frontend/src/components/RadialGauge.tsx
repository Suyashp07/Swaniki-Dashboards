interface RadialGaugeProps {
  label: string;
  used: number | null;
  limit: number | null;
  size?: number;
}

export function RadialGauge({ label, used, limit, size = 104 }: RadialGaugeProps) {
  const hasData = used !== null && limit !== null && limit > 0;
  const pct = hasData ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const strokeColor = !hasData
    ? '#cbd5e1'
    : pct >= 85
      ? '#dc2626'
      : pct >= 70
        ? '#d97706'
        : '#0f172a';

  return (
    <div className="flex flex-col items-center justify-center gap-2">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#e2e8f0"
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
              style={{ transition: 'stroke-dashoffset 500ms ease' }}
            />
          ) : (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#cbd5e1"
              strokeWidth={strokeWidth}
              strokeDasharray="4 5"
            />
          )}
        </svg>

        <div className="absolute inset-0 flex items-center justify-center">
          {hasData ? (
            <span className="text-base font-semibold text-slate-900">{pct}%</span>
          ) : (
            <span className="text-[11px] text-slate-400">Awaiting</span>
          )}
        </div>
      </div>
      <span className="text-xs font-medium text-slate-600">{label}</span>
    </div>
  );
}
