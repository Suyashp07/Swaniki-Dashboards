import { useEffect, useState } from 'react';
import { fetchOverview, triggerLiveSync } from './api/dashboardApi';
import type { OverviewResponse } from './types/dashboard';
import { RadialGauge } from './components/RadialGauge';
import { MetricBar } from './components/MetricBar';
import { ProjectsVisualTab } from './components/ProjectsVisualTab';
import { ProjectDetailsTab } from './components/ProjectDetailsTab';

type ProjectTab = 'visuals' | 'details';

export function App() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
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
        <header className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Swaniki Dashboard</h1>
            <p className="text-xs text-slate-500">AWS, Render & Vercel health and plan capacity</p>
          </div>
          <button
            onClick={() => loadData(true)}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Probing...' : 'Refresh'}
          </button>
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
                />
                <RadialGauge
                  label="RAM Used"
                  used={overview.totalRamUsedMb}
                  limit={overview.totalRamLimitMb}
                />
                <RadialGauge
                  label="Disk Used"
                  used={overview.totalDiskUsedGb}
                  limit={overview.totalDiskLimitGb}
                />
                <RadialGauge
                  label="Budget Used"
                  used={overview.totalMonthlyCostUsd}
                  limit={overview.totalMonthlyBudgetUsd}
                />
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                  Projects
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
                Plans
              </h2>
              <div className="grid gap-4 md:grid-cols-3">
                {overview.planQuotas.map((quota) => (
                  <div
                    key={quota.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[11px] font-semibold uppercase text-slate-500">
                          {quota.provider}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900">{quota.planName}</h3>
                      </div>
                      <span
                        className={`h-2.5 w-2.5 rounded-full mt-1 ${
                          quota.telemetryConnected ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                    </div>
                    <div className="space-y-2.5">
                      <MetricBar label="RAM" used={quota.ramUsedMb} limit={quota.ramLimitMb} />
                      <MetricBar label="Storage" used={quota.diskUsedGb} limit={quota.diskLimitGb} />
                      <MetricBar
                        label="Bandwidth"
                        used={quota.bandwidthUsedGb}
                        limit={quota.bandwidthLimitGb}
                      />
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
