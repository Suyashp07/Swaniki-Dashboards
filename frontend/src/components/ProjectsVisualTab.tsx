import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Project, ServiceResource } from '../types/dashboard';
import { RadialGauge } from './RadialGauge';

interface ProjectsVisualTabProps {
  projects: Project[];
  onSelectProject: (projectId: number) => void;
}

const STATUS_COLORS: Record<string, string> = {
  HEALTHY: '#10b981',
  DEGRADED: '#f59e0b',
  DOWN: '#dc2626',
  UNKNOWN: '#94a3b8',
};

const SERIES_COLORS = [
  '#0f172a',
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
];

function shortName(name: string, max = 18): string {
  return name.length <= max ? name : `${name.slice(0, max - 1)}…`;
}

export function ProjectsVisualTab({ projects, onSelectProject }: ProjectsVisualTabProps) {
  const allServices: (ServiceResource & { projectName: string })[] = projects.flatMap((p) =>
    p.services.map((s) => ({ ...s, projectName: p.name }))
  );

  // 1. Service Health Distribution (Donut)
  const statusCounts = ['HEALTHY', 'DEGRADED', 'DOWN', 'UNKNOWN']
    .map((status) => ({
      name: status,
      value: allServices.filter((s) => s.status.toUpperCase() === status).length,
      color: STATUS_COLORS[status],
    }))
    .filter((d) => d.value > 0);

  // 2. Provider Health Breakdown (Stacked Bar)
  const providerMap = new Map<
    string,
    { provider: string; HEALTHY: number; DEGRADED: number; DOWN: number; UNKNOWN: number }
  >();
  for (const s of allServices) {
    const key = s.provider || 'Other';
    if (!providerMap.has(key)) {
      providerMap.set(key, { provider: key, HEALTHY: 0, DEGRADED: 0, DOWN: 0, UNKNOWN: 0 });
    }
    const bucket = providerMap.get(key)!;
    const st = s.status.toUpperCase();
    if (st === 'HEALTHY') bucket.HEALTHY += 1;
    else if (st === 'DEGRADED') bucket.DEGRADED += 1;
    else if (st === 'DOWN') bucket.DOWN += 1;
    else bucket.UNKNOWN += 1;
  }
  const providerData = Array.from(providerMap.values());

  // 3. Current Response Latency by Service (Horizontal BarChart)
  const latencyBarData = allServices
    .filter((s) => s.latencyMs !== null)
    .map((s) => ({
      name: shortName(s.name, 22),
      fullName: s.name,
      latencyMs: s.latencyMs ?? 0,
      status: s.status.toUpperCase(),
      color: STATUS_COLORS[s.status.toUpperCase()] ?? STATUS_COLORS.UNKNOWN,
    }))
    .sort((a, b) => b.latencyMs - a.latencyMs);

  // 4. Multi-Service Latency Trend (LineChart over recent probe samples)
  const probedServices = allServices.filter((s) => s.latencyHistory && s.latencyHistory.length > 0);
  const maxSamples = probedServices.reduce((m, s) => Math.max(m, s.latencyHistory.length), 0);
  const trendData = Array.from({ length: maxSamples }, (_, idx) => {
    const point: Record<string, string | number> = { sample: `#${idx + 1}` };
    for (const s of probedServices) {
      const offset = maxSamples - s.latencyHistory.length;
      if (idx >= offset) {
        point[s.name] = s.latencyHistory[idx - offset];
      }
    }
    return point;
  });

  // 5. Resource Utilization % across services with real metrics
  const resourceData = allServices
    .filter(
      (s) =>
        (s.ramUsedMb !== null && s.ramLimitMb !== null && s.ramLimitMb > 0) ||
        (s.diskUsedGb !== null && s.diskLimitGb !== null && s.diskLimitGb > 0) ||
        s.cpuPercent !== null ||
        (s.bandwidthUsedGb !== null && s.bandwidthLimitGb !== null && s.bandwidthLimitGb > 0)
    )
    .map((s) => ({
      name: shortName(s.name, 18),
      RAM:
        s.ramUsedMb !== null && s.ramLimitMb
          ? Math.min(100, Math.round((s.ramUsedMb / s.ramLimitMb) * 100))
          : 0,
      Disk:
        s.diskUsedGb !== null && s.diskLimitGb
          ? Math.min(100, Math.round((s.diskUsedGb / s.diskLimitGb) * 100))
          : 0,
      CPU: s.cpuPercent !== null ? Math.min(100, Math.round(s.cpuPercent)) : 0,
      Bandwidth:
        s.bandwidthUsedGb !== null && s.bandwidthLimitGb
          ? Math.min(100, Math.round((s.bandwidthUsedGb / s.bandwidthLimitGb) * 100))
          : 0,
    }));

  return (
    <div className="space-y-6">
      {/* Row 1: Project Health Visual Matrix */}
      <div className="grid gap-4 md:grid-cols-3">
        {projects.map((project) => {
          const total = project.services.length;
          const healthy = project.services.filter((s) => s.status === 'HEALTHY').length;
          const latencies = project.services
            .map((s) => s.latencyMs)
            .filter((v): v is number => v !== null);
          const avgLatency =
            latencies.length > 0
              ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
              : null;

          const serviceChartData = project.services.map((s) => ({
            name: shortName(s.name, 12),
            ms: s.latencyMs ?? 0,
            color: STATUS_COLORS[s.status.toUpperCase()] ?? STATUS_COLORS.UNKNOWN,
          }));

          return (
            <button
              key={project.id}
              type="button"
              onClick={() => onSelectProject(project.id)}
              title="Click to inspect project details and logs"
              className="group rounded-xl border border-slate-200 bg-white p-5 text-left transition hover:border-slate-400 hover:shadow-sm cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 truncate">
                  {project.name}
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {project.services.map((s) => (
                    <span
                      key={s.id}
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor:
                          STATUS_COLORS[s.status.toUpperCase()] ?? STATUS_COLORS.UNKNOWN,
                      }}
                    />
                  ))}
                </span>
              </div>

              <div className="mt-4 flex items-center gap-4">
                <RadialGauge label="Healthy" used={healthy} limit={total || 1} size={86} />
                <div className="flex-1 h-24 min-w-0">
                  {latencies.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={serviceChartData} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '4px 8px',
                            fontSize: '11px',
                            color: '#f8fafc',
                          }}
                          itemStyle={{ color: '#f8fafc' }}
                          formatter={(val) => [`${val ?? 0} ms`, 'Latency']}
                        />
                        <Bar dataKey="ms" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                          {serviceChartData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50">
                      <span className="text-[11px] text-slate-400">No latency chart</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                <span>{avgLatency !== null ? `Avg ${avgLatency} ms` : 'Awaiting probes'}</span>
                <span className="font-medium text-slate-700 group-hover:text-slate-950">
                  Inspect →
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Row 2: Service Health Donut & Provider Distribution */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Service Health Distribution</h3>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="relative h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusCounts}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                    isAnimationActive={false}
                  >
                    {statusCounts.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900">{allServices.length}</span>
                <span className="text-[11px] text-slate-500">Services</span>
              </div>
            </div>

            <div className="space-y-2.5">
              {statusCounts.map((item) => {
                const pct =
                  allServices.length > 0
                    ? Math.round((item.value / allServices.length) * 100)
                    : 0;
                return (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-slate-700">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.name}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {item.value} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Provider Health Footprint</h3>
          <div className="mt-4 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={providerData} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="provider" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="HEALTHY" stackId="a" fill={STATUS_COLORS.HEALTHY} radius={[0, 0, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="DEGRADED" stackId="a" fill={STATUS_COLORS.DEGRADED} isAnimationActive={false} />
                <Bar dataKey="DOWN" stackId="a" fill={STATUS_COLORS.DOWN} isAnimationActive={false} />
                <Bar dataKey="UNKNOWN" stackId="a" fill={STATUS_COLORS.UNKNOWN} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Live Latency Bar Chart & Multi-Service Latency Trend Line Chart */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Live Latency by Service (ms)</h3>
          <div className="mt-4 h-64">
            {latencyBarData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={latencyBarData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, bottom: 4, left: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} unit="ms" />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
                    tick={{ fontSize: 11, fill: '#334155' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                    itemStyle={{ color: '#f8fafc' }}
                    formatter={(value) => [`${value ?? 0} ms`, 'Response Time']}
                  />
                  <Bar dataKey="latencyMs" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    {latencyBarData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                No live probe latencies recorded yet
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Latency Trend Across Probes (ms)</h3>
          <div className="mt-4 h-64">
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="sample" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} unit="ms" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '11px',
                      color: '#f8fafc',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {probedServices.map((s, idx) => (
                    <Line
                      key={s.id}
                      type="monotone"
                      dataKey={s.name}
                      stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                      activeDot={{ r: 4 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                Latency history will appear after probes complete
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 4: Resource Utilization Visual Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Resource Utilization by Service (%)</h3>
          <span className="text-[11px] text-slate-500">
            RAM, Disk, CPU & Bandwidth where telemetry is connected
          </span>
        </div>
        <div className="mt-4 h-60">
          {resourceData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resourceData} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f8fafc',
                  }}
                  formatter={(val) => [`${val ?? 0}%`]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="RAM" fill="#0f172a" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Disk" fill="#2563eb" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="CPU" fill="#f59e0b" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Bandwidth" fill="#10b981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
              Awaiting OS/API resource metrics (RAM/Disk/CPU) from EC2 Agent or Render/Vercel APIs
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
