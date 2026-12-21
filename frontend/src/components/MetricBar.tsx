interface MetricBarProps {
  label: string;
  used: number;
  limit: number;
  unit: string;
  decimals?: number;
}

export function MetricBar({ label, used, limit, unit, decimals = 0 }: MetricBarProps) {
  if (limit <= 0) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{label}</span>
          <span className="text-slate-500">N/A on tier</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-800/70" />
      </div>
    );
  }

  const pct = Math.min(100, Math.round((used / limit) * 100));
  const remaining = Math.max(0, limit - used);

  const barColor =
    pct >= 85
      ? 'from-rose-500 to-amber-400 shadow-[0_0_12px_rgba(244,63,94,0.45)]'
      : pct >= 70
        ? 'from-amber-400 to-yellow-300 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
        : 'from-cyan-400 to-emerald-400 shadow-[0_0_12px_rgba(34,211,238,0.3)]';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300 font-medium">{label}</span>
        <span className="text-slate-400 tabular-nums">
          <span className="text-slate-100 font-medium">{used.toFixed(decimals)}</span> / {limit.toFixed(decimals)} {unit}
          <span className="ml-2 text-emerald-400/90">({remaining.toFixed(decimals)} {unit} left)</span>
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80">
        <div
          className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
