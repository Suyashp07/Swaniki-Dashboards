import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchProjectLogs } from '../api/dashboardApi';
import type { Project, ServiceLog } from '../types/dashboard';
import { CloudflareAnalyticsCard } from './CloudflareAnalyticsCard';
import { LatencySparkline } from './LatencySparkline';
import { MetricBar } from './MetricBar';

interface ProjectDetailsTabProps {
  projects: Project[];
  selectedProjectId: number | null;
  onSelectProject: (projectId: number) => void;
  refreshToken: number;
}

const STATUS_DOT: Record<string, string> = {
  HEALTHY: 'bg-emerald-500',
  DEGRADED: 'bg-amber-500',
  DOWN: 'bg-red-600',
  UNKNOWN: 'bg-slate-300',
};

const LEVEL_BADGE: Record<string, string> = {
  INFO: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  WARN: 'bg-amber-50 text-amber-700 border-amber-200',
  ERROR: 'bg-red-50 text-red-700 border-red-200',
};

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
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
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');

  useEffect(() => {
    setServiceFilter('ALL');
    setSourceFilter('ALL');
  }, [selectedProject?.id]);

  const loadLogs = useCallback(async () => {
    if (!selectedProject) return;
    setLogsLoading(true);
    setLogsError(null);
    try {
      const data = await fetchProjectLogs(selectedProject.id, { limit: 100 });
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

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    for (const entry of logs) {
      if (entry.source) set.add(entry.source);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((entry) => {
      if (serviceFilter !== 'ALL' && String(entry.serviceId ?? '') !== serviceFilter) {
        return false;
      }
      if (sourceFilter !== 'ALL' && entry.source !== sourceFilter) {
        return false;
      }
      if (levelFilter !== 'ALL' && entry.level.toUpperCase() !== levelFilter) {
        return false;
      }
      return true;
    });
  }, [logs, serviceFilter, sourceFilter, levelFilter]);

  if (!selectedProject) {
    return null;
  }

  return (
    <div className="space-y-5">
      {/* Specific Project Selector */}
      <div className="flex flex-wrap gap-2">
        {projects.map((project) => {
          const active = project.id === selectedProject.id;
          return (
            <button
              key={project.id}
              type="button"
              onClick={() => onSelectProject(project.id)}
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium cursor-pointer ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${STATUS_DOT[project.status] ?? STATUS_DOT.UNKNOWN}`}
              />
              <span>{project.name}</span>
            </button>
          );
        })}
      </div>

      {/* Selected Project In-Depth Details */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{selectedProject.name}</h3>
            <p className="text-xs text-slate-500">{selectedProject.description}</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
              {selectedProject.environment}
            </span>
            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
              {selectedProject.status}
            </span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {selectedProject.services.map((service) => (
            <div
              key={service.id}
              className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                      STATUS_DOT[service.status] ?? STATUS_DOT.UNKNOWN
                    }`}
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900">{service.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {service.role} • {service.planName}
                    </p>
                  </div>
                </div>
                <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {service.provider}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-[11px]">
                <div>
                  <span className="text-slate-400 block">Status</span>
                  <span className="font-medium text-slate-800">{service.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Telemetry Source</span>
                  <span className="font-medium text-slate-800">{service.telemetrySource}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Host Location</span>
                  <span className="font-medium text-slate-800">{service.hostLocation}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">HTTP / Signal</span>
                  <span className="font-medium text-slate-800">
                    {service.httpStatus !== null
                      ? service.httpStatus === 0
                        ? 'Unreachable'
                        : `HTTP ${service.httpStatus}`
                      : 'Awaiting'}
                    {service.liveDetail ? ` • ${service.liveDetail}` : ''}
                  </span>
                </div>
                {service.endpointUrl && (
                  <div className="col-span-2">
                    <span className="text-slate-400 block">Endpoint</span>
                    <a
                      href={service.endpointUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-700 underline break-all"
                    >
                      {service.endpointUrl}
                    </a>
                  </div>
                )}
                <div className="col-span-2">
                  <span className="text-slate-400 block">Last Synced</span>
                  <span className="font-medium text-slate-800">
                    {formatTimestamp(service.lastSyncedAt)}
                  </span>
                </div>
              </div>

              <LatencySparkline points={service.latencyHistory} status={service.status} />

              <div className="space-y-2">
                <MetricBar label="RAM" used={service.ramUsedMb} limit={service.ramLimitMb} />
                <MetricBar label="Disk" used={service.diskUsedGb} limit={service.diskLimitGb} />
                <MetricBar
                  label="Bandwidth"
                  used={service.bandwidthUsedGb}
                  limit={service.bandwidthLimitGb}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cloudflare Domain & Visitor Analytics */}
      {(selectedProject.domainAnalytics ?? []).length > 0 ? (
        selectedProject.domainAnalytics!.map((analytics) => (
          <CloudflareAnalyticsCard key={analytics.domain} analytics={analytics} />
        ))
      ) : (
        selectedProject.services.some((s) =>
          s.hostLocation.toLowerCase().includes('cloudflare')
        ) && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-medium text-slate-800">
              Cloudflare Edge & Visitor Analytics
            </span>
            <span className="text-slate-500">
              Awaiting <code className="rounded bg-slate-100 px-1.5 py-0.5">CLOUDFLARE_API_TOKEN</code> on backend to pull visitors, page views, cache ratio & threats.
            </span>
          </div>
        )
      )}

      {/* Project Logs */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <h3 className="text-sm font-semibold text-slate-900">Logs</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
            >
              <option value="ALL">All Services</option>
              {selectedProject.services.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
            >
              <option value="ALL">All Types</option>
              {availableSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>

            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
            >
              <option value="ALL">All Levels</option>
              <option value="INFO">INFO</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
            </select>

            <button
              type="button"
              onClick={loadLogs}
              disabled={logsLoading}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              {logsLoading ? 'Loading...' : 'Reload'}
            </button>
          </div>
        </div>

        {logsError && (
          <div className="border-b border-red-200 bg-red-50 px-5 py-2 text-xs text-red-700">
            {logsError}
          </div>
        )}

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 text-xs">
          {filteredLogs.length === 0 ? (
            <div className="px-5 py-6 text-center text-slate-400">
              {logsLoading ? 'Loading logs...' : 'No logs recorded for this project yet.'}
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-baseline gap-2.5 px-5 py-2.5">
                <span className="font-mono text-[11px] text-slate-400 shrink-0">
                  {formatTimestamp(log.createdAt)}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${
                    LEVEL_BADGE[log.level.toUpperCase()] ??
                    'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {log.level}
                </span>
                <span className="font-medium text-slate-700 shrink-0">{log.serviceName}</span>
                <span className="text-[11px] text-slate-400 shrink-0">({log.source})</span>
                <span className="text-slate-800 break-all">{log.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
