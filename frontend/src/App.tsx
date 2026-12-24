import { useEffect, useState } from 'react';
import { fetchOverview, fetchProviderStatus, triggerLiveSync } from './api/dashboardApi';
import type { OverviewResponse, ProviderStatus } from './types/dashboard';
import { RadialGauge } from './components/RadialGauge';
import { MetricBar } from './components/MetricBar';
import { ProjectsVisualTab } from './components/ProjectsVisualTab';
import { ProjectDetailsTab } from './components/ProjectDetailsTab';

type ProjectTab = 'visuals' | 'details';

function formatNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function App() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProjectTab>('visuals');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const loadData = async (runLiveProbe = false) => {
    setLoading(true);
    setError(null);
    try {
      let data = runLiveProbe ? await triggerLiveSync() : await fetchOverview();
      if (
        !runLiveProbe &&
        (data.projects.length === 0 || (data.healthyServices === 0 && data.warningServices === 0))
      ) {
        data = await triggerLiveSync();
      }
      setOverview(data);
      setSelectedProjectId((prev) => {
        if (prev !== null && data.projects.some((p) => p.id === prev)) {
          return prev;
        }
        return data.projects[0]?.id ?? null;
      });
      setRefreshToken((n) => n + 1);
      fetchProviderStatus().then(setProviderStatus).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  const handleInspectProject = (projectId: number) => {
    setSelectedProjectId(projectId);
    setActiveTab('details');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-5 py-8 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Swaniki Dashboard</h1>
            <p className="text-xs text-slate-500">
              Live infrastructure telemetry across AWS, Render, Vercel & Cloudflare
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {providerStatus && (
              <div className="hidden sm:flex items-center gap-1.5 mr-1">
                {(['aws', 'render', 'vercel', 'cloudflare'] as const).map((key) => {
                  const info = providerStatus[key];
                  if (!info) return null;
                  return (
                    <span
                      key={key}
                      title={info.mode}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600"
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          info.connected ? 'bg-emerald-500' : 'bg-amber-400'
                        }`}
                      />
                      {key.toUpperCase()}
                    </span>
                  );
                })}
              </div>
            )}
            <button
              onClick={() => loadData(true)}
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Probing...' : 'Refresh'}
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {overview && (
          <>
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 place-items-center">
                <RadialGauge
                  label="Services Healthy"
                  used={overview.healthyServices}
                  limit={overview.totalServices}
                  variant="health"
                  sublabel={`${overview.healthyServices} / ${overview.totalServices} online • ${overview.warningServices} warning`}
                />
                <RadialGauge
                  label="RAM Used"
                  used={overview.totalRamUsedMb}
                  limit={overview.totalRamLimitMb}
                  sublabel={
                    overview.totalRamUsedMb !== null && overview.totalRamLimitMb !== null
                      ? `${formatNum(overview.totalRamUsedMb)} / ${formatNum(overview.totalRamLimitMb)} MB`
                      : 'Awaiting telemetry'
                  }
                />
                <RadialGauge
                  label="Disk Used"
                  used={overview.totalDiskUsedGb}
                  limit={overview.totalDiskLimitGb}
                  sublabel={
                    overview.totalDiskUsedGb !== null && overview.totalDiskLimitGb !== null
                      ? `${formatNum(overview.totalDiskUsedGb)} / ${formatNum(overview.totalDiskLimitGb)} GB`
                      : 'Awaiting telemetry'
                  }
                />
                <RadialGauge
                  label="Budget Used"
                  used={overview.totalMonthlyCostUsd}
                  limit={overview.totalMonthlyBudgetUsd}
                  sublabel={
                    overview.totalMonthlyCostUsd !== null && overview.totalMonthlyBudgetUsd !== null
                      ? `$${overview.totalMonthlyCostUsd.toFixed(2)} / $${overview.totalMonthlyBudgetUsd.toFixed(2)}`
                      : 'No billing API connected'
                  }
                />
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                  Projects & Platforms
                </h2>

                <div
                  role="tablist"
                  aria-label="Projects view tabs"
                  className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'visuals'}
                    onClick={() => setActiveTab('visuals')}
                    className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                      activeTab === 'visuals'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Visual Overview
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'details'}
                    onClick={() => setActiveTab('details')}
                    className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                      activeTab === 'details'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Details & Logs
                  </button>
                </div>
              </div>

              {activeTab === 'visuals' ? (
                <ProjectsVisualTab
                  projects={overview.projects}
                  alerts={overview.alerts}
                  planQuotas={overview.planQuotas}
                  providerStatus={providerStatus}
                  onSelectProject={handleInspectProject}
                />
              ) : (
                <ProjectDetailsTab
                  projects={overview.projects}
                  selectedProjectId={selectedProjectId}
                  onSelectProject={setSelectedProjectId}
                  refreshToken={refreshToken}
                />
              )}
            </section>

            <section className="space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                Purchased Plans & Quotas
              </h2>
              <div className="grid gap-4 md:grid-cols-3">
                {overview.planQuotas.map((quota) => (
                  <div
                    key={quota.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase text-slate-500">
                          {quota.provider}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900">{quota.planName}</h3>
                        <p className="text-[11px] text-slate-500">{quota.accountLabel}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          quota.telemetryConnected
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-50 text-slate-500'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            quota.telemetryConnected ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        {quota.telemetryConnected ? 'Live' : 'Pending'}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      <MetricBar
                        label="RAM"
                        used={quota.ramUsedMb}
                        limit={quota.ramLimitMb}
                        detail={
                          quota.ramUsedMb !== null && quota.ramLimitMb !== null
                            ? `${formatNum(quota.ramUsedMb)} / ${formatNum(quota.ramLimitMb)} MB`
                            : quota.ramLimitMb !== null
                              ? `${formatNum(quota.ramLimitMb)} MB cap`
                              : undefined
                        }
                      />
                      <MetricBar
                        label="Storage"
                        used={quota.diskUsedGb}
                        limit={quota.diskLimitGb}
                        detail={
                          quota.diskUsedGb !== null && quota.diskLimitGb !== null
                            ? `${formatNum(quota.diskUsedGb)} / ${formatNum(quota.diskLimitGb)} GB`
                            : undefined
                        }
                      />
                      <MetricBar
                        label="Bandwidth"
                        used={quota.bandwidthUsedGb}
                        limit={quota.bandwidthLimitGb}
                        detail={
                          quota.bandwidthUsedGb !== null && quota.bandwidthLimitGb !== null
                            ? `${formatNum(quota.bandwidthUsedGb)} / ${formatNum(quota.bandwidthLimitGb)} GB`
                            : quota.bandwidthLimitGb !== null
                              ? `${formatNum(quota.bandwidthLimitGb)} GB limit`
                              : undefined
                        }
                      />
                      {quota.buildMinutesLimit !== null && (
                        <MetricBar
                          label="Build Minutes"
                          used={quota.buildMinutesUsed}
                          limit={quota.buildMinutesLimit}
                          detail={
                            quota.buildMinutesUsed !== null
                              ? `${quota.buildMinutesUsed} / ${quota.buildMinutesLimit} min`
                              : `${quota.buildMinutesLimit} min limit`
                          }
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                      <span>Resets day {quota.resetDayOfMonth} of month</span>
                      {quota.monthlyCostUsd !== null && (
                        <span className="font-medium text-slate-800">
                          ${quota.monthlyCostUsd.toFixed(2)}/mo
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
