interface MetricBarProps {
  label: string;
  used: number | null;
  limit: number | null;
  detail?: string;
}

export function MetricBar({ label, used, limit, detail }: MetricBarProps) {
  const hasData = used !== null && limit !== null && limit > 0;
  const pct = hasData ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  const barColor =
    pct >= 85 ? 'bg-red-600' : pct >= 70 ? 'bg-amber-500' : 'bg-slate-900';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-600 font-medium">{label}</span>
        <span className={hasData ? 'text-slate-900 font-medium tabular-nums' : 'text-slate-400 tabular-nums'}>
          {hasData ? (detail ? `${detail} (${pct}%)` : `${pct}%`) : detail ?? 'Awaiting'}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        {hasData && (
          <div
            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
    </div>
  );
}
