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
import type { PlanQuota, Project, ProviderStatus, ServiceResource } from '../types/dashboard';
import { LatencySparkline } from './LatencySparkline';
import { MetricBar } from './MetricBar';
import { PlatformBreakdownSection } from './PlatformBreakdownSection';
import { RadialGauge } from './RadialGauge';

interface ProjectsVisualTabProps {
  projects: Project[];
  alerts: string[];
  planQuotas: PlanQuota[];
  providerStatus: ProviderStatus | null;
  onSelectProject: (projectId: number) => void;
  section?: 'overview' | 'projects' | 'all';
}

const STATUS_DOT: Record<string, string> = {
  HEALTHY: 'bg-emerald-500',
  DEGRADED: 'bg-amber-500',
  DOWN: 'bg-red-600',
  UNKNOWN: 'bg-slate-300',
};

const STATUS_BADGE: Record<string, string> = {
  HEALTHY: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  DEGRADED: 'border-amber-200 bg-amber-50 text-amber-700',
  DOWN: 'border-red-200 bg-red-50 text-red-700',
  UNKNOWN: 'border-slate-200 bg-slate-100 text-slate-600',
};

const STATUS_COLOR: Record<string, string> = {
  HEALTHY: '#10b981',
  DEGRADED: '#d97706',
  DOWN: '#dc2626',
  UNKNOWN: '#94a3b8',
};

const SERIES_COLORS = ['#0f172a', '#2563eb', '#10b981', '#d97706', '#7c3aed', '#e11d48'];

function sumPair(
  services: ServiceResource[],
  getUsed: (s: ServiceResource) => number | null,
  getLimit: (s: ServiceResource) => number | null
): { used: number | null; limit: number | null } {
  let used = 0;
  let limit = 0;
  let hasData = false;
  for (const s of services) {
    const u = getUsed(s);
    const l = getLimit(s);
    if (u !== null && l !== null && l > 0) {
      hasData = true;
      used += u;
      limit += l;
    }
  }
  return hasData ? { used, limit } : { used: null, limit: null };
}

function formatNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function formatDuration(ms: number | null): string {
  if (ms === null) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${ms}ms`;
}

function shortName(name: string, max = 22): string {
  return name.length <= max ? name : `${name.slice(0, max - 1)}…`;
}

export function ProjectsVisualTab({
  projects,
  alerts,
  planQuotas,
  providerStatus,
  onSelectProject,
  section = 'all',
}: ProjectsVisualTabProps) {
  const showOverview = section === 'all' || section === 'overview';
  const showProjects = section === 'all' || section === 'projects';
  const showPlatforms = section === 'all';
  const allServices = projects.flatMap((p) => p.services);

  // 1. Health Distribution Donut
  const healthDistribution = ['HEALTHY', 'DEGRADED', 'DOWN', 'UNKNOWN']
    .map((status) => ({
      name: status,
      value: allServices.filter((s) => s.status.toUpperCase() === status).length,
      color: STATUS_COLOR[status],
    }))
    .filter((d) => d.value > 0);

  // 2. Provider Status Stacked Bar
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
  const providerChartData = Array.from(providerMap.values());

  // 3. Response Time Bar Chart (services with real latencyMs)
  const latencyBars = allServices
    .filter((s) => s.latencyMs !== null)
    .map((s) => ({
      name: shortName(s.name, 22),
      ms: s.latencyMs ?? 0,
      color: STATUS_COLOR[s.status.toUpperCase()] ?? STATUS_COLOR.UNKNOWN,
    }))
    .sort((a, b) => b.ms - a.ms);

  // 4. Multi-Service Probe History Line Chart (only services with real samples)
  const historyServices = allServices.filter((s) => s.latencyHistory && s.latencyHistory.length > 0);
  const maxSamples = historyServices.reduce((m, s) => Math.max(m, s.latencyHistory.length), 0);
  const trendData = Array.from({ length: maxSamples }, (_, idx) => {
    const row: Record<string, string | number> = { sample: `#${idx + 1}` };
    for (const s of historyServices) {
      const offset = maxSamples - s.latencyHistory.length;
      if (idx >= offset) {
        row[s.name] = s.latencyHistory[idx - offset];
      }
    }
    return row;
  });

  // 5. Unique Cloudflare domains across all projects (deduplicated so swaniki.com isn't counted twice)
  const uniqueDomainsMap = new Map<string, NonNullable<Project['domainAnalytics']>[number]>();
  for (const p of projects) {
    for (const da of p.domainAnalytics ?? []) {
      if (!uniqueDomainsMap.has(da.domain)) {
        uniqueDomainsMap.set(da.domain, da);
      }
    }
  }
  const uniqueDomains = Array.from(uniqueDomainsMap.values());

  return (
    <div className="space-y-6">
      {/* Live Alerts Strip (only shown when real alerts exist) */}
      {showOverview && alerts.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-red-800">
            Active Alerts ({alerts.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {alerts.map((alert, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                {alert}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Row 1: Fleet Health Donut & Provider Footprint */}
      {showOverview && (
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Service Health Distribution</h3>
            <span className="text-[11px] text-slate-500">{allServices.length} total services</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="relative h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={healthDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={3}
                    isAnimationActive={false}
                  >
                    {healthDistribution.map((entry) => (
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
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {allServices.length}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-slate-500">Services</span>
              </div>
            </div>

            <div className="space-y-3">
              {healthDistribution.map((item) => {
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
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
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

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Health by Platform</h3>
            <span className="text-[11px] text-slate-500">
              {providerChartData.length} active providers
            </span>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={providerChartData}
                margin={{ top: 8, right: 12, bottom: 0, left: -18 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="provider" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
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
                <Bar dataKey="HEALTHY" stackId="a" fill={STATUS_COLOR.HEALTHY} isAnimationActive={false} />
                <Bar dataKey="DEGRADED" stackId="a" fill={STATUS_COLOR.DEGRADED} isAnimationActive={false} />
                <Bar dataKey="DOWN" stackId="a" fill={STATUS_COLOR.DOWN} isAnimationActive={false} />
                <Bar
                  dataKey="UNKNOWN"
                  stackId="a"
                  fill={STATUS_COLOR.UNKNOWN}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      )}

      {/* Row 2: Response Time Bar & Multi-Service Probe Trend */}
      {showOverview && (
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Latest Response Time by Service</h3>
            <span className="text-[11px] text-slate-500">Live probe duration</span>
          </div>
          <div className="h-56">
            {latencyBars.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={latencyBars}
                  layout="vertical"
                  margin={{ top: 4, right: 20, bottom: 4, left: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}s` : `${v}ms`)}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={136}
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
                    formatter={(val) => [formatDuration(Number(val ?? 0)), 'Response Time']}
                  />
                  <Bar dataKey="ms" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    {latencyBars.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                No probe response samples yet
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Response History Trend</h3>
            <span className="text-[11px] text-slate-500">Last {maxSamples} probe checks</span>
          </div>
          <div className="h-56">
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 6, right: 16, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="sample" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}s` : `${v}ms`)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '11px',
                      color: '#f8fafc',
                    }}
                    formatter={(val) => [formatDuration(Number(val ?? 0))]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  {historyServices.map((s, idx) => (
                    <Line
                      key={s.id}
                      type="monotone"
                      dataKey={s.name}
                      stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 2 }}
                      activeDot={{ r: 4 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                No historical samples yet
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Row 3: Cloudflare Website Traffic Summary (Overview) */}
      {showOverview && uniqueDomains.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Website Traffic & Views (Cloudflare • Last 7 Days)
              </h3>
              <p className="text-[11px] text-slate-500">
                Live edge analytics across {uniqueDomains.map((d) => d.domain).join(' & ')}
              </p>
            </div>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
              Live
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {uniqueDomains.map((da) => (
              <div
                key={da.domain}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">{da.domain}</span>
                  <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">
                    {da.planName} • SSL {da.sslMode}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase text-slate-500">Visitors (7d)</span>
                    <span className="text-base font-semibold text-slate-900 tabular-nums">
                      {da.visitors7d.toLocaleString()}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      Today: {da.visitorsToday.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-slate-500">Page Views</span>
                    <span className="text-base font-semibold text-slate-900 tabular-nums">
                      {da.pageViews7d.toLocaleString()}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      Today: {da.pageViewsToday.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-slate-500">Requests</span>
                    <span className="text-base font-semibold text-slate-900 tabular-nums">
                      {da.requests7d.toLocaleString()}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      {da.cacheHitRatePercent.toFixed(1)}% cached
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-slate-500">Threats</span>
                    <span className="text-base font-semibold text-slate-900 tabular-nums">
                      {da.threats7d.toLocaleString()}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      5xx: {da.status5xx7d.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 4: Elaborate Platform-by-Platform Breakdown */}
      {showPlatforms && (
        <PlatformBreakdownSection
          projects={projects}
          planQuotas={planQuotas}
          providerStatus={providerStatus}
          onSelectProject={onSelectProject}
        />
      )}

      {/* Row 4: Elaborate Project Visual Cards */}
      {showProjects && (
      <div className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Projects Overview ({projects.length})
        </h3>

        {projects.map((project) => {
          const total = project.services.length;
          const healthy = project.services.filter((s) => s.status === 'HEALTHY').length;
          const ram = sumPair(project.services, (s) => s.ramUsedMb, (s) => s.ramLimitMb);
          const disk = sumPair(project.services, (s) => s.diskUsedGb, (s) => s.diskLimitGb);
          const bandwidth = sumPair(
            project.services,
            (s) => s.bandwidthUsedGb,
            (s) => s.bandwidthLimitGb
          );
          const cpuValues = project.services
            .map((s) => s.cpuPercent)
            .filter((v): v is number => v !== null);
          const avgCpu =
            cpuValues.length > 0
              ? cpuValues.reduce((a, b) => a + b, 0) / cpuValues.length
              : null;

          return (
            <div
              key={project.id}
              onClick={() => onSelectProject(project.id)}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 cursor-pointer transition hover:border-slate-400"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{project.name}</h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        STATUS_BADGE[project.status] ?? STATUS_BADGE.UNKNOWN
                      }`}
                    >
                      {project.status}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                      {project.environment}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{project.description}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    {project.services.map((s) => (
                      <span
                        key={s.id}
                        title={`${s.name}: ${s.status}`}
                        className={`h-2.5 w-2.5 rounded-full ${
                          STATUS_DOT[s.status] ?? STATUS_DOT.UNKNOWN
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-medium text-slate-600">
                    Details & Logs →
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 place-items-center">
                <RadialGauge
                  label="Services Healthy"
                  used={healthy}
                  limit={total}
                  variant="health"
                  sublabel={`${healthy} / ${total} online`}
                />
                <RadialGauge
                  label="RAM Used"
                  used={ram.used}
                  limit={ram.limit}
                  sublabel={
                    ram.used !== null && ram.limit !== null
                      ? `${formatNum(ram.used)} / ${formatNum(ram.limit)} MB`
                      : 'Awaiting'
                  }
                />
                <RadialGauge
                  label="Disk Used"
                  used={disk.used}
                  limit={disk.limit}
                  sublabel={
                    disk.used !== null && disk.limit !== null
                      ? `${formatNum(disk.used)} / ${formatNum(disk.limit)} GB`
                      : 'Awaiting'
                  }
                />
                <RadialGauge
                  label="Bandwidth Used"
                  used={bandwidth.used}
                  limit={bandwidth.limit}
                  sublabel={
                    bandwidth.used !== null && bandwidth.limit !== null
                      ? `${formatNum(bandwidth.used)} / ${formatNum(bandwidth.limit)} GB`
                      : avgCpu !== null
                        ? `CPU ${avgCpu.toFixed(2)}%`
                        : 'Awaiting'
                  }
                />
              </div>

              {/* Inline Cloudflare Visitors & Page Views Strip */}
              {(project.domainAnalytics ?? []).length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs">
                  {project.domainAnalytics!.slice(0, 1).map((da) => (
                    <div key={da.domain} className="contents">
                      <div>
                        <span className="block text-[10px] uppercase text-slate-500">
                          Domain ({da.zoneStatus})
                        </span>
                        <span className="font-semibold text-slate-900">{da.domain}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-slate-500">
                          Visitors (7d / Today)
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {da.visitors7d.toLocaleString()} / {da.visitorsToday.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-slate-500">
                          Page Views (7d / Today)
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {da.pageViews7d.toLocaleString()} / {da.pageViewsToday.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-slate-500">
                          Requests (7d)
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {da.requests7d.toLocaleString()} ({da.cacheHitRatePercent.toFixed(0)}% cached)
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-slate-500">
                          Threats Blocked
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {da.threats7d.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 pt-3 border-t border-slate-100">
                {project.services.map((service) => (
                  <div
                    key={service.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              STATUS_DOT[service.status] ?? STATUS_DOT.UNKNOWN
                            }`}
                          />
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {service.name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                          {service.role} • {service.hostLocation}
                        </div>
                      </div>
                      <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-700 shrink-0">
                        {service.provider}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600 truncate">
                        {service.httpStatus !== null
                          ? service.httpStatus === 0
                            ? 'Unreachable'
                            : `HTTP ${service.httpStatus}`
                          : 'Not probed'}
                        {service.liveDetail ? ` • ${service.liveDetail}` : ''}
                      </span>
                      <span className="font-mono text-slate-700 shrink-0 tabular-nums">
                        {formatDuration(service.latencyMs)}
                      </span>
                    </div>

                    <LatencySparkline points={service.latencyHistory} status={service.status} />

                    <div className="space-y-2">
                      <MetricBar
                        label="RAM"
                        used={service.ramUsedMb}
                        limit={service.ramLimitMb}
                        detail={
                          service.ramUsedMb !== null && service.ramLimitMb !== null
                            ? `${formatNum(service.ramUsedMb)} / ${formatNum(service.ramLimitMb)} MB`
                            : service.ramLimitMb !== null
                              ? `${formatNum(service.ramLimitMb)} MB limit`
                              : undefined
                        }
                      />
                      <MetricBar
                        label="Disk"
                        used={service.diskUsedGb}
                        limit={service.diskLimitGb}
                        detail={
                          service.diskUsedGb !== null && service.diskLimitGb !== null
                            ? `${formatNum(service.diskUsedGb)} / ${formatNum(service.diskLimitGb)} GB`
                            : undefined
                        }
                      />
                      <MetricBar
                        label="Bandwidth"
                        used={service.bandwidthUsedGb}
                        limit={service.bandwidthLimitGb}
                        detail={
                          service.bandwidthUsedGb !== null && service.bandwidthLimitGb !== null
                            ? `${formatNum(service.bandwidthUsedGb)} / ${formatNum(service.bandwidthLimitGb)} GB`
                            : service.bandwidthLimitGb !== null
                              ? `${formatNum(service.bandwidthLimitGb)} GB limit`
                              : undefined
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
