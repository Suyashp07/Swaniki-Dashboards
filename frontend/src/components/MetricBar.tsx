interface MetricBarProps {
  label: string;
  used: number | null;
  limit: number | null;
}

export function MetricBar({ label, used, limit }: MetricBarProps) {
  const hasData = used !== null && limit !== null && limit > 0;
  const pct = hasData ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  const barColor =
    pct >= 85
      ? 'from-rose-500 to-amber-400 shadow-[0_0_12px_rgba(244,63,94,0.45)]'
      : pct >= 70
        ? 'from-amber-400 to-yellow-300 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
        : 'from-cyan-400 to-emerald-400 shadow-[0_0_12px_rgba(34,211,238,0.3)]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-300 font-medium">{label}</span>
        <span className={hasData ? 'text-cyan-300 font-medium' : 'text-slate-500'}>
          {hasData ? `${pct}% used` : 'Awaiting live feed'}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80">
        {hasData ? (
          <div
            className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        ) : (
          <div className="h-full w-full bg-slate-800/40" />
        )}
      </div>
    </div>
  );
}
