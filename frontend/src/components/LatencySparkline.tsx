interface LatencySparklineProps {
  points: number[];
  status: string;
}

export function LatencySparkline({ points, status }: LatencySparklineProps) {
  if (!points || points.length === 0) {
    return (
      <div className="h-10 flex items-center justify-center rounded-lg bg-slate-950/50 border border-slate-800/60">
        <span className="text-[11px] text-slate-500">No probe samples yet</span>
      </div>
    );
  }

  const width = 220;
  const height = 40;
  const max = Math.max(...points, 100);
  const min = Math.min(...points, 0);
  const span = Math.max(1, max - min);

  const coords = points.map((val, idx) => {
    const x = points.length === 1 ? width / 2 : (idx / (points.length - 1)) * (width - 8) + 4;
    const y = height - 6 - ((val - min) / span) * (height - 12);
    return `${x},${y}`;
  });

  const stroke =
    status === 'DOWN' ? '#f43f5e' : status === 'DEGRADED' ? '#fbbf24' : '#22d3ee';

  return (
    <div className="rounded-lg bg-slate-950/55 border border-slate-800/70 px-2 py-1.5">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-9 overflow-visible">
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords.join(' ')}
          style={{ filter: `drop-shadow(0 0 6px ${stroke}66)` }}
        />
        {points.length > 0 && (() => {
          const last = coords[coords.length - 1].split(',');
          return <circle cx={last[0]} cy={last[1]} r="3.2" fill={stroke} />;
        })()}
      </svg>
    </div>
  );
}
