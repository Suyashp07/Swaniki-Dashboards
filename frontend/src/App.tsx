import { useEffect, useState } from 'react';
import { RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { fetchOverview, fetchProviderStatus, triggerLiveSync } from './api/dashboardApi';
import type { OverviewResponse, ProviderStatus } from './types/dashboard';
import { Sidebar, type NavTab } from './components/Sidebar';
import { ProjectCard } from './components/ProjectCard';
import { RadialGauge } from './components/RadialGauge';
import { MetricBar } from './components/MetricBar';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async (runLiveProbe = false) => {
    setLoading(true);
    setError(null);
    try {
      const [ov, prov] = await Promise.all([
        runLiveProbe ? triggerLiveSync() : fetchOverview(),
        fetchProviderStatus(),
      ]);
      setOverview(ov);
      setProviders(prov);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Spring Boot backend');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <Sidebar activeTab={activeTab} onSelect={setActiveTab} />

      <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-white tracking-tight">
              {activeTab === 'overview' && 'Ambient Infrastructure Pulse'}
              {activeTab === 'projects' && 'Live Project Topology'}
              {activeTab === 'plans' && 'Purchased Plans & Remaining Capacity'}
              {activeTab === 'providers' && 'Connected Telemetry Sources'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Visual-only health, resource saturation, and plan capacity across AWS, Render, and Vercel.
            </p>
          </div>

          <button
            onClick={() => loadData(true)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/70 px-4 py-2 text-sm font-medium text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Live Probe
          </button>
        </header>

        {error && (
          <div className="ambient-card rounded-2xl border-rose-500/30 bg-rose-950/25 p-5 flex items-start gap-3 text-rose-200">
            <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium">Backend Connection Issue</p>
              <p className="mt-1 text-rose-300/80">{error}</p>
            </div>
          </div>
        )}

        {overview && (
          <>
            {(activeTab === 'overview' || activeTab === 'plans') && (
              <section className="ambient-card rounded-2xl p-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6 place-items-center">
                  <RadialGauge
                    label="Live Services Healthy"
                    used={overview.healthyServices}
                    limit={overview.totalServices}
                    accent="emerald"
                  />
                  <RadialGauge
                    label="RAM Saturation"
                    used={overview.totalRamUsedMb}
                    limit={overview.totalRamLimitMb}
                    accent="cyan"
                  />
                  <RadialGauge
                    label="Disk Space Used"
                    used={overview.totalDiskUsedGb}
                    limit={overview.totalDiskLimitGb}
                    accent="indigo"
                  />
                  <RadialGauge
                    label="Monthly Budget"
                    used={overview.totalMonthlyCostUsd}
                    limit={overview.totalMonthlyBudgetUsd}
                    accent="amber"
                  />
                </div>
              </section>
            )}

            {activeTab === 'overview' && overview.alerts.length > 0 && (
              <section className="ambient-card rounded-2xl p-5 border-amber-500/25">
                <div className="flex flex-wrap items-center gap-3">
                  {overview.alerts.map((alert, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 border border-amber-500/30 px-3 py-1 text-xs text-amber-200"
                    >
                      <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                      {alert}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {(activeTab === 'overview' || activeTab === 'projects') && (
              <section className="space-y-5">
                {overview.projects.map((project) => (
                  <ProjectCard key={project.id} project={project} />
                ))}
              </section>
            )}

            {activeTab === 'plans' && (
              <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {overview.planQuotas.map((quota) => (
                  <div key={quota.id} className="ambient-card rounded-2xl p-6 space-y-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                          {quota.provider}
                        </span>
                        <h3 className="mt-0.5 text-lg font-semibold text-white">{quota.planName}</h3>
                        <p className="text-xs text-slate-400">{quota.accountLabel}</p>
                      </div>
                      <span
                        className={`h-3 w-3 rounded-full mt-1 ${
                          quota.telemetryConnected
                            ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.7)]'
                            : 'bg-slate-600'
                        }`}
                        title={quota.telemetryConnected ? 'Live Telemetry Connected' : 'Awaiting API Key / Agent'}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4 py-2 place-items-center">
                      <RadialGauge label="RAM" used={quota.ramUsedMb} limit={quota.ramLimitMb} size={92} accent="cyan" />
                      <RadialGauge label="Storage" used={quota.diskUsedGb} limit={quota.diskLimitGb} size={92} accent="indigo" />
                    </div>

                    <div className="space-y-3">
                      <MetricBar label="Bandwidth" used={quota.bandwidthUsedGb} limit={quota.bandwidthLimitGb} />
                      <MetricBar label="Build Quota" used={quota.buildMinutesUsed} limit={quota.buildMinutesLimit} />
                    </div>
                  </div>
                ))}
              </section>
            )}

            {activeTab === 'providers' && providers && (
              <section className="space-y-6">
                <div className="grid gap-4 md:grid-cols-3">
                  {Object.entries(providers).map(([name, info]) => (
                    <div key={name} className="ambient-card rounded-2xl p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-semibold uppercase text-white">{name}</h3>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            info.connected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {info.mode}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="ambient-card rounded-2xl p-6 space-y-3">
                  <h3 className="text-base font-semibold text-white">Connect Real RAM & Disk Telemetry</h3>
                  <p className="text-sm text-slate-400">
                    Live HTTP reachability and latency are already active. To populate real RAM, Disk, and Bandwidth gauges without dummy data, run <code className="text-cyan-300">agent/ec2-metrics-agent.sh</code> on <code className="text-cyan-300">15.206.246.11</code> and set <code className="text-cyan-300">RENDER_API_KEY</code> / <code className="text-cyan-300">VERCEL_TOKEN</code> in <code className="text-cyan-300">application.yml</code>.
                  </p>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
