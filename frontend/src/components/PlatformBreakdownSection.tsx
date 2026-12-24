import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PlanQuota, Project, ProviderStatus, ServiceResource } from '../types/dashboard';
import { MetricBar } from './MetricBar';
import { RadialGauge } from './RadialGauge';

interface PlatformBreakdownSectionProps {
  projects: Project[];
  planQuotas: PlanQuota[];
  providerStatus: ProviderStatus | null;
  onSelectProject: (projectId: number) => void;
}

type EnrichedService = ServiceResource & { projectId: number; projectName: string };

const STATUS_DOT: Record<string, string> = {
  HEALTHY: 'bg-emerald-500',
  DEGRADED: 'bg-amber-500',
  DOWN: 'bg-red-600',
  UNKNOWN: 'bg-slate-300',
};

const STATUS_COLOR: Record<string, string> = {
  HEALTHY: '#10b981',
  DEGRADED: '#d97706',
  DOWN: '#dc2626',
  UNKNOWN: '#94a3b8',
};

function formatDuration(ms: number | null): string {
  if (ms === null) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${ms}ms`;
}

function formatNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function shortName(name: string, max = 18): string {
  return name.length <= max ? name : `${name.slice(0, max - 1)}…`;
}

export function PlatformBreakdownSection({
  projects,
  planQuotas,
  providerStatus,
  onSelectProject,
}: PlatformBreakdownSectionProps) {
  const allServices: EnrichedService[] = projects.flatMap((p) =>
    p.services.map((s) => ({ ...s, projectId: p.id, projectName: p.name }))
  );

  const providers = ['AWS', 'Render', 'Vercel'] as const;

  const getProviderInfo = (provider: (typeof providers)[number]) => {
    const key = provider.toLowerCase() as 'aws' | 'render' | 'vercel';
    return providerStatus?.[key] ?? null;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Platform Breakdown (AWS • Render • Vercel)
        </h3>
        {providerStatus?.cloudflare && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-600">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                providerStatus.cloudflare.connected ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
            />
            Cloudflare: {providerStatus.cloudflare.mode}
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {providers.map((provider) => {
          const services = allServices.filter(
            (s) => s.provider.toLowerCase() === provider.toLowerCase()
          );
          const quota = planQuotas.find(
            (q) => q.provider.toLowerCase() === provider.toLowerCase()
          );
          const statusInfo = getProviderInfo(provider);
          const healthyCount = services.filter((s) => s.status === 'HEALTHY').length;
          const downCount = services.filter((s) => s.status === 'DOWN').length;

          const ramUsed = services.reduce((acc, s) => acc + (s.ramUsedMb ?? 0), 0);
          const hasRamUsed = services.some((s) => s.ramUsedMb !== null);
          const ramLimit = services.reduce((acc, s) => acc + (s.ramLimitMb ?? 0), 0);
          const diskUsed = services.reduce((acc, s) => acc + (s.diskUsedGb ?? 0), 0);
          const hasDiskUsed = services.some((s) => s.diskUsedGb !== null);
          const diskLimit = services.reduce((acc, s) => acc + (s.diskLimitGb ?? 0), 0);
          const cpuValues = services.map((s) => s.cpuPercent).filter((v): v is number => v !== null);
          const avgCpu =
            cpuValues.length > 0
              ? cpuValues.reduce((a, b) => a + b, 0) / cpuValues.length
              : null;

          const chartData = services
            .filter((s) => s.latencyMs !== null)
            .map((s) => ({
              name: shortName(s.name, 14),
              ms: s.latencyMs ?? 0,
              color: STATUS_COLOR[s.status] ?? STATUS_COLOR.UNKNOWN,
            }));

          return (
            <div
              key={provider}
              className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col gap-4"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-base font-semibold text-slate-900">{provider}</h4>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        downCount > 0
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : healthyCount === services.length && services.length > 0
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {healthyCount}/{services.length} Healthy
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {quota?.accountLabel ?? statusInfo?.mode ?? 'Live Probe'}
                  </p>
                </div>
                <span
                  title={statusInfo?.mode ?? ''}
                  className={`mt-1 h-2.5 w-2.5 rounded-full shrink-0 ${
                    statusInfo?.connected || quota?.telemetryConnected
                      ? 'bg-emerald-500'
                      : 'bg-amber-400'
                  }`}
                />
              </div>

              {/* Gauges row */}
              <div className="grid grid-cols-2 gap-3 place-items-center">
                <RadialGauge
                  label="Health"
                  used={healthyCount}
                  limit={services.length || null}
                  size={84}
                  variant="health"
                  sublabel={`${healthyCount}/${services.length} up`}
                />
                {hasRamUsed && ramLimit > 0 ? (
                  <RadialGauge
                    label="RAM Used"
                    used={ramUsed}
                    limit={ramLimit}
                    size={84}
                    sublabel={`${formatNum(ramUsed)} / ${formatNum(ramLimit)} MB`}
                  />
                ) : quota?.ramLimitMb ? (
                  <RadialGauge
                    label="RAM Quota"
                    used={quota.ramUsedMb}
                    limit={quota.ramLimitMb}
                    size={84}
                    sublabel={`${formatNum(quota.ramLimitMb)} MB limit`}
                  />
                ) : (
                  <RadialGauge
                    label="Bandwidth"
                    used={quota?.bandwidthUsedGb ?? null}
                    limit={quota?.bandwidthLimitGb ?? null}
                    size={84}
                    sublabel={
                      quota?.bandwidthLimitGb ? `${formatNum(quota.bandwidthLimitGb)} GB limit` : 'Awaiting'
                    }
                  />
                )}
              </div>

              {/* Real Platform Metrics */}
              <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                <MetricBar
                  label="RAM"
                  used={hasRamUsed ? ramUsed : quota?.ramUsedMb ?? null}
                  limit={ramLimit > 0 ? ramLimit : quota?.ramLimitMb ?? null}
                  detail={
                    hasRamUsed && ramLimit > 0
                      ? `${formatNum(ramUsed)} / ${formatNum(ramLimit)} MB`
                      : ramLimit > 0
                        ? `${formatNum(ramLimit)} MB cap`
                        : undefined
                  }
                />
                <MetricBar
                  label="Disk"
                  used={hasDiskUsed ? diskUsed : quota?.diskUsedGb ?? null}
                  limit={diskLimit > 0 ? diskLimit : quota?.diskLimitGb ?? null}
                  detail={
                    hasDiskUsed && diskLimit > 0
                      ? `${formatNum(diskUsed)} / ${formatNum(diskLimit)} GB`
                      : undefined
                  }
                />
                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-600">
                  <span>Mode: {statusInfo?.mode ?? 'Live Probe'}</span>
                  {avgCpu !== null && (
                    <span className="font-medium text-slate-800 tabular-nums">
                      CPU {avgCpu.toFixed(2)}%
                    </span>
                  )}
                  {avgCpu === null && quota?.buildMinutesLimit != null && (
                    <span className="font-medium text-slate-700 tabular-nums">
                      {quota.buildMinutesLimit} build min
                    </span>
                  )}
                </div>
              </div>

              {/* Per-Platform Response Time Mini Bar Chart */}
              {chartData.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500">
                    Latest Response Time by Service
                  </div>
                  <div className="h-24">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 4, right: 6, bottom: 0, left: -18 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                        <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            border: 'none',
                            borderRadius: '6px',
                            fontSize: '11px',
                            color: '#f8fafc',
                          }}
                          formatter={(val) => [formatDuration(Number(val ?? 0)), 'Response']}
                        />
                        <Bar dataKey="ms" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                          {chartData.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Services hosted on this platform */}
              <div className="mt-auto space-y-1.5 border-t border-slate-100 pt-3">
                {services.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectProject(s.projectId)}
                    className="w-full flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11px] hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          STATUS_DOT[s.status] ?? STATUS_DOT.UNKNOWN
                        }`}
                      />
                      <span className="truncate font-medium text-slate-800">{s.name}</span>
                    </span>
                    <span className="shrink-0 text-slate-500 tabular-nums">
                      {s.httpStatus ? `HTTP ${s.httpStatus}` : s.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
