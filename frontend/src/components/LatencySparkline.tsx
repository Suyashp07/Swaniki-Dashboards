interface LatencySparklineProps {
  points: number[];
  status: string;
}

export function LatencySparkline({ points, status }: LatencySparklineProps) {
  if (!points || points.length === 0) {
    return (
      <div className="h-9 flex items-center justify-center rounded border border-slate-200 bg-slate-50">
        <span className="text-[11px] text-slate-400">No probe samples</span>
      </div>
    );
  }

  const width = 220;
  const height = 36;
  const max = Math.max(...points, 100);
  const min = Math.min(...points, 0);
  const span = Math.max(1, max - min);

  const coords = points.map((val, idx) => {
    const x = points.length === 1 ? width / 2 : (idx / (points.length - 1)) * (width - 8) + 4;
    const y = height - 5 - ((val - min) / span) * (height - 10);
    return `${x},${y}`;
  });

  const stroke =
    status === 'DOWN' ? '#dc2626' : status === 'DEGRADED' ? '#d97706' : '#0f172a';

  return (
    <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-8 overflow-visible">
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords.join(' ')}
        />
        {points.length > 0 && (() => {
          const last = coords[coords.length - 1].split(',');
          return <circle cx={last[0]} cy={last[1]} r="2.8" fill={stroke} />;
        })()}
      </svg>
    </div>
  );
}
