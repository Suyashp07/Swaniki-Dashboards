import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';

interface LatencySparklineProps {
  points: number[];
  status: string;
}

export function LatencySparkline({ points, status }: LatencySparklineProps) {
  const gradientId = useId();

  if (!points || points.length === 0) {
    return (
      <div className="h-10 flex items-center justify-center rounded border border-slate-200 bg-slate-50">
        <span className="text-[11px] text-slate-400">No probe samples</span>
      </div>
    );
  }

  const stroke =
    status === 'DOWN' ? '#dc2626' : status === 'DEGRADED' ? '#d97706' : '#0f172a';

  const data = points.map((ms, index) => ({
    sample: index + 1,
    ms,
  }));

  return (
    <div className="h-10 rounded border border-slate-200 bg-slate-50 px-1.5 py-1">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 3, right: 4, bottom: 3, left: 4 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={stroke} stopOpacity={0.18} />
              <stop offset="95%" stopColor={stroke} stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={['dataMin - 10', 'dataMax + 10']} />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0f172a',
              border: 'none',
              borderRadius: '6px',
              padding: '3px 7px',
              fontSize: '11px',
              color: '#f8fafc',
            }}
            itemStyle={{ color: '#f8fafc', padding: 0 }}
            labelStyle={{ display: 'none' }}
            formatter={(value) => [`${value} ms`, 'Latency']}
          />
          <Area
            type="monotone"
            dataKey="ms"
            stroke={stroke}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
            dot={(dotProps) => {
              if (dotProps.index !== data.length - 1 || dotProps.cx == null || dotProps.cy == null) {
                return <g key={dotProps.index} />;
              }
              return (
                <circle
                  key={dotProps.index}
                  cx={dotProps.cx}
                  cy={dotProps.cy}
                  r={2.8}
                  fill={stroke}
                />
              );
            }}
            activeDot={{ r: 3.5, fill: stroke, stroke: '#ffffff', strokeWidth: 1.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
