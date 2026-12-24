import { PolarAngleAxis, RadialBar, RadialBarChart } from 'recharts';

interface RadialGaugeProps {
  label: string;
  used: number | null;
  limit: number | null;
  size?: number;
  variant?: 'usage' | 'health';
  sublabel?: string;
}

export function RadialGauge({
  label,
  used,
  limit,
  size = 104,
  variant = 'usage',
  sublabel,
}: RadialGaugeProps) {
  const hasData = used !== null && limit !== null && limit > 0;
  const pct = hasData ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  const strokeColor = !hasData
    ? '#cbd5e1'
    : variant === 'health'
      ? pct === 100
        ? '#10b981'
        : pct >= 50
          ? '#d97706'
          : '#dc2626'
      : pct >= 85
        ? '#dc2626'
        : pct >= 70
          ? '#d97706'
          : '#0f172a';

  const data = [{ name: label, value: hasData ? pct : 0 }];

  return (
    <div className="flex flex-col items-center justify-center gap-1.5">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <RadialBarChart
          width={size}
          height={size}
          cx="50%"
          cy="50%"
          innerRadius={size / 2 - 12}
          outerRadius={size / 2 - 4}
          barSize={8}
          data={data}
          startAngle={90}
          endAngle={-270}
        >
          <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
          <RadialBar
            background={{ fill: hasData ? '#e2e8f0' : '#f1f5f9' }}
            dataKey="value"
            cornerRadius={4}
            fill={strokeColor}
            isAnimationActive={false}
          />
        </RadialBarChart>

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {hasData ? (
            <span className="text-base font-semibold text-slate-900 tabular-nums">{pct}%</span>
          ) : (
            <span className="text-[11px] text-slate-400">Awaiting</span>
          )}
        </div>
      </div>
      <div className="text-center leading-tight">
        <div className="text-xs font-medium text-slate-700">{label}</div>
        {sublabel && <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">{sublabel}</div>}
      </div>
    </div>
  );
}
