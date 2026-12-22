import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  ExternalLink,
  RefreshCw,
  Search,
  Server,
  Terminal,
} from 'lucide-react';
import { fetchProjectLogs } from '../api/dashboardApi';
import type { Project, ServiceLog, ServiceResource } from '../types/dashboard';
import { LatencySparkline } from './LatencySparkline';
import { MetricBar } from './MetricBar';

interface ProjectDetailsTabProps {
  projects: Project[];
  selectedProjectId: number | null;
  onSelectProject: (projectId: number) => void;
  refreshToken: number;
}

const STATUS_BADGE: Record<string, string> = {
  HEALTHY: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  DEGRADED: 'border-amber-200 bg-amber-50 text-amber-700',
  DOWN: 'border-red-200 bg-red-50 text-red-700',
  UNKNOWN: 'border-slate-200 bg-slate-100 text-slate-600',
};

const STATUS_DOT: Record<string, string> = {
  HEALTHY: 'bg-emerald-500',
  DEGRADED: 'bg-amber-500',
  DOWN: 'bg-red-600',
  UNKNOWN: 'bg-slate-400',
};

const LOG_LEVEL_STYLE: Record<string, string> = {
  INFO: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  WARN: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ERROR: 'bg-red-500/15 text-red-300 border-red-500/30',
};

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString(undefined, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function computeLatencyStats(service: ServiceResource) {
  const pts = service.latencyHistory ?? [];
  if (pts.length === 0) {
    return { min: null, avg: null, max: null };
  }
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const avg = Math.round(pts.reduce((a, b) => a + b, 0) / pts.length);
  return { min, avg, max };
}

export function ProjectDetailsTab({
  projects,
  selectedProjectId,
  onSelectProject,
  refreshToken,
}: ProjectDetailsTabProps) {
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null,
    [projects, selectedProjectId]
  );

  const [logs, setLogs] = useState<ServiceLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Reset service filter when switching projects
  useEffect(() => {
    setServiceFilter('ALL');
  }, [selectedProject?.id]);

  const loadLogs = useCallback(async () => {
    if (!selectedProject) return;
    setLogsLoading(true);
    setLogsError(null);
    try {
      const data = await fetchProjectLogs(selectedProject.id, { limit: 150 });
      setLogs(data);
    } catch (err) {
      setLogsError(err instanceof Error ? err.message : 'Unable to load project logs');
    } finally {
      setLogsLoading(false);
    }
  }, [selectedProject]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, refreshToken]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (serviceFilter !== 'ALL' && String(entry.serviceId ?? '') !== serviceFilter) {
        return false;
      }
      if (levelFilter !== 'ALL' && entry.level.toUpperCase() !== levelFilter) {
        return false;
      }
      if (q) {
        const hay = `${entry.serviceName} ${entry.provider} ${entry.source} ${entry.message}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, serviceFilter, levelFilter, searchQuery]);

  if (!selectedProject) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        No projects registered yet.
      </div>
    );
  }

  const healthyCount = selectedProject.services.filter((s) => s.status === 'HEALTHY').length;
  const latencies = selectedProject.services
    .map((s) => s.latencyMs)
    .filter((v): v is number => v !== null);
  const avgProjectLatency =
    latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : null;

  const ramServices = selectedProject.services.filter(
    (s) => s.ramUsedMb !== null && s.ramLimitMb !== null
  );
  const ramUsedTotal = ramServices.reduce((acc, s) => acc + (s.ramUsedMb ?? 0), 0);
  const ramLimitTotal = ramServices.reduce((acc, s) => acc + (s.ramLimitMb ?? 0), 0);

  const syncTimes = selectedProject.services
    .map((s) => s.lastSyncedAt)
    .filter((v): v is string => v !== null)
    .sort();
  const latestSync = syncTimes.length > 0 ? syncTimes[syncTimes.length - 1] : null;

  return (
    <div className="space-y-6">
      {/* Specific Project Selector */}
      <div className="flex flex-wrap items-center gap-2">
        {projects.map((project) => {
          const isSelected = project.id === selectedProject.id;
          const pHealthy = project.services.filter((s) => s.status === 'HEALTHY').length;
          return (
            <button
              key={project.id}
              type="button"
              onClick={() => onSelectProject(project.id)}
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                isSelected
                  ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  STATUS_DOT[project.status] ?? STATUS_DOT.UNKNOWN
                }`}
              />
              <span>{project.name}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  isSelected ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {pHealthy}/{project.services.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Project In-Depth Overview Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-slate-900">{selectedProject.name}</h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  STATUS_BADGE[selectedProject.status] ?? STATUS_BADGE.UNKNOWN
                }`}
              >
                {selectedProject.status}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                {selectedProject.environment}
              </span>
            </div>
            <p className="text-xs text-slate-500">{selectedProject.description}</p>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            <div className="font-medium text-slate-700">Slug: {selectedProject.slug}</div>
            <div>Last synced: {formatTimestamp(latestSync)}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500">Services Healthy</div>
            <div className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums">
              {healthyCount} / {selectedProject.services.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500">Avg Live Latency</div>
            <div className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums">
              {avgProjectLatency !== null ? `${avgProjectLatency} ms` : 'Awaiting'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500">Reported RAM</div>
            <div className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums">
              {ramServices.length > 0
                ? `${Math.round(ramUsedTotal)} / ${Math.round(ramLimitTotal)} MB`
                : 'Awaiting'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-500">Log Entries</div>
            <div className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums">
              {logs.length} recorded
            </div>
          </div>
        </div>
      </div>

      {/* In-Depth Service Inspector Cards */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Server className="h-3.5 w-3.5" />
          <span>Service Telemetry Breakdown ({selectedProject.services.length})</span>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {selectedProject.services.map((service) => {
            const stats = computeLatencyStats(service);
            return (
              <div
                key={service.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          STATUS_DOT[service.status] ?? STATUS_DOT.UNKNOWN
                        }`}
                      />
                      <h4 className="text-sm font-semibold text-slate-900 truncate">
                        {service.name}
                      </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                        {service.role}
                      </span>
                      <span>•</span>
                      <span>{service.planName}</span>
                      <span>•</span>
                      <span className="font-mono text-[10px] text-slate-600">
                        {service.telemetrySource}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {service.provider}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        STATUS_BADGE[service.status] ?? STATUS_BADGE.UNKNOWN
                      }`}
                    >
                      {service.status}
                    </span>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wide text-slate-400">
                      Host / Region
                    </span>
                    <span className="font-medium text-slate-800">{service.hostLocation}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase tracking-wide text-slate-400">
                      HTTP & Signal
                    </span>
                    <span className="font-medium text-slate-800">
                      {service.httpStatus !== null
                        ? service.httpStatus === 0
                          ? 'Connection Failed'
                          : `HTTP ${service.httpStatus}`
                        : 'Not probed'}
                      {service.liveDetail ? ` • ${service.liveDetail}` : ''}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[10px] uppercase tracking-wide text-slate-400">
                      Endpoint URL
                    </span>
                    {service.endpointUrl ? (
                      <a
                        href={service.endpointUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-600 hover:underline break-all"
                      >
                        {service.endpointUrl}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        Not configured (awaiting provider API or health endpoint)
                      </span>
                    )}
                  </div>
                </div>

                {/* Latency Stats + Sparkline */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1 font-medium text-slate-600">
                      <Activity className="h-3.5 w-3.5 text-slate-400" />
                      Latency Telemetry
                    </span>
                    <div className="flex items-center gap-3 font-mono text-slate-700 tabular-nums">
                      <span>Now: {service.latencyMs !== null ? `${service.latencyMs}ms` : '—'}</span>
                      <span>Min: {stats.min !== null ? `${stats.min}ms` : '—'}</span>
                      <span>Avg: {stats.avg !== null ? `${stats.avg}ms` : '—'}</span>
                      <span>Max: {stats.max !== null ? `${stats.max}ms` : '—'}</span>
                    </div>
                  </div>
                  <LatencySparkline points={service.latencyHistory} status={service.status} />
                </div>

                {/* Resource Usage */}
                <div className="space-y-2 pt-1">
                  <MetricBar
                    label="RAM"
                    used={service.ramUsedMb}
                    limit={service.ramLimitMb}
                    unit="MB"
                  />
                  <MetricBar
                    label="Disk"
                    used={service.diskUsedGb}
                    limit={service.diskLimitGb}
                    unit="GB"
                  />
                  <MetricBar
                    label="Bandwidth"
                    used={service.bandwidthUsedGb}
                    limit={service.bandwidthLimitGb}
                    unit="GB"
                  />
                </div>

                {/* Footer meta */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Synced: {formatTimestamp(service.lastSyncedAt)}
                  </span>
                  <div className="flex items-center gap-3">
                    {service.cpuPercent !== null && (
                      <span className="font-medium text-slate-700">
                        CPU: {service.cpuPercent.toFixed(2)}%
                      </span>
                    )}
                    {service.monthlySpendUsd !== null && (
                      <span className="font-medium text-slate-700">
                        Spend: ${service.monthlySpendUsd.toFixed(2)}
                        {service.monthlyBudgetUsd !== null
                          ? ` / $${service.monthlyBudgetUsd.toFixed(2)}`
                          : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Project Logs Console */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-slate-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Project Logs — {selectedProject.name}
            </h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
              {filteredLogs.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="ALL">All Services</option>
              {selectedProject.services.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>

            <div className="flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
              {['ALL', 'INFO', 'WARN', 'ERROR'].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer transition ${
                    levelFilter === lvl
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter logs..."
                className="w-40 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-700 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={loadLogs}
              disabled={logsLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${logsLoading ? 'animate-spin' : ''}`} />
              Reload
            </button>
          </div>
        </div>

        {logsError && (
          <div className="border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs text-red-700">
            {logsError}
          </div>
        )}

        <div className="max-h-96 overflow-y-auto bg-slate-950 p-4 font-mono text-xs text-slate-200">
          {logsLoading && logs.length === 0 ? (
            <div className="py-8 text-center text-slate-400">Loading project logs...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-8 text-center text-slate-400">
              No logs match the current filter. Click Refresh above to run a live probe & sync.
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-baseline gap-2 rounded px-2 py-1 hover:bg-slate-900/80 leading-relaxed"
                >
                  <span className="text-slate-500 shrink-0">{formatTimeOnly(log.createdAt)}</span>
                  <span
                    className={`rounded border px-1.5 py-0.2 text-[10px] font-semibold shrink-0 ${
                      LOG_LEVEL_STYLE[log.level.toUpperCase()] ??
                      'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {log.level}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.2 text-[10px] text-slate-300 shrink-0">
                    {log.source}
                  </span>
                  <span className="font-semibold text-sky-300 shrink-0">
                    [{log.provider} • {log.serviceName}]
                  </span>
                  {(log.httpStatus !== null || log.latencyMs !== null) && (
                    <span className="text-slate-400 shrink-0">
                      ({log.httpStatus !== null ? `HTTP ${log.httpStatus}` : ''}
                      {log.httpStatus !== null && log.latencyMs !== null ? ' · ' : ''}
                      {log.latencyMs !== null ? `${log.latencyMs}ms` : ''})
                    </span>
                  )}
                  <span className="text-slate-100 break-all">{log.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
