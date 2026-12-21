import { useEffect, useState } from 'react';
import { RefreshCw, AlertCircle, Cpu, HardDrive, Wallet, Activity, CheckCircle2 } from 'lucide-react';
import { fetchOverview, fetchProviderStatus } from './api/dashboardApi';
import type { OverviewResponse, ProviderStatus } from './types/dashboard';
import { Sidebar, type NavTab } from './components/Sidebar';
import { ProjectCard } from './components/ProjectCard';
import { MetricBar } from './components/MetricBar';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, prov] = await Promise.all([fetchOverview(), fetchProviderStatus()]);
      setOverview(ov);
      setProviders(prov);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Spring Boot backend');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <Sidebar activeTab={activeTab} onSelect={setActiveTab} />

      <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-white tracking-tight">
              {activeTab === 'overview' && 'Infrastructure Overview'}
              {activeTab === 'projects' && 'Yash Honda & Internal Projects'}
              {activeTab === 'plans' && 'Purchased Plans & Remaining Quota'}
              {activeTab === 'providers' && 'Provider Connections & EC2 Agent'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Plain-English analytics of space, RAM, server health, and remaining plan capacity.
            </p>
          </div>

          <button
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/70 px-4 py-2 text-sm font-medium text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </header>

        {error && (
          <div className="ambient-card rounded-2xl border-rose-500/30 bg-rose-950/25 p-5 flex items-start gap-3 text-rose-200">
            <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium">Backend Connection Issue</p>
              <p className="mt-1 text-rose-300/80">{error}. Ensure Spring Boot is running on port 8080.</p>
            </div>
          </div>
        )}

        {overview && (
          <>
            {(activeTab === 'overview' || activeTab === 'plans') && (
              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="ambient-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
                    <span>SYSTEM HEALTH</span>
                    <Activity className="h-4 w-4 text-emerald-400" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold text-white">
                    {overview.healthyServices} / {overview.totalServices}
                    <span className="ml-2 text-xs font-normal text-slate-400">services healthy</span>
                  </p>
                  <p className="mt-1 text-xs text-amber-300">
                    {overview.warningServices} needing attention
                  </p>
                </div>

                <div className="ambient-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
                    <span>TOTAL RAM USED</span>
                    <Cpu className="h-4 w-4 text-cyan-400" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold text-white tabular-nums">
                    {Math.round(overview.totalRamUsedMb)} <span className="text-sm font-normal text-slate-400">MB</span>
                  </p>
                  <p className="mt-1 text-xs text-emerald-400 tabular-nums">
                    {Math.max(0, Math.round(overview.totalRamLimitMb - overview.totalRamUsedMb))} MB remaining of{' '}
                    {Math.round(overview.totalRamLimitMb)} MB
                  </p>
                </div>

                <div className="ambient-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
                    <span>DISK SPACE USED</span>
                    <HardDrive className="h-4 w-4 text-indigo-400" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold text-white tabular-nums">
                    {overview.totalDiskUsedGb.toFixed(1)}{' '}
                    <span className="text-sm font-normal text-slate-400">GB</span>
                  </p>
                  <p className="mt-1 text-xs text-emerald-400 tabular-nums">
                    {Math.max(0, overview.totalDiskLimitGb - overview.totalDiskUsedGb).toFixed(1)} GB left of{' '}
                    {overview.totalDiskLimitGb.toFixed(1)} GB
                  </p>
                </div>

                <div className="ambient-card rounded-2xl p-5">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
                    <span>MONTHLY BUDGET</span>
                    <Wallet className="h-4 w-4 text-amber-400" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold text-white tabular-nums">
                    ${overview.totalMonthlyCostUsd.toFixed(2)}
                  </p>
                  <p className="mt-1 text-xs text-slate-400 tabular-nums">
                    of ${overview.totalMonthlyBudgetUsd.toFixed(2)} monthly cap
                  </p>
                </div>
              </section>
            )}

            {activeTab === 'overview' && overview.alerts.length > 0 && (
              <section className="ambient-card rounded-2xl p-5 border-amber-500/25">
                <h3 className="text-sm font-semibold text-amber-300 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4" />
                  Active Capacity Alerts
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  {overview.alerts.map((alert, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                      {alert}
                    </li>
                  ))}
                </ul>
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
                  <div key={quota.id} className="ambient-card rounded-2xl p-6 space-y-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                          {quota.provider}
                        </span>
                        <h3 className="mt-0.5 text-lg font-semibold text-white">{quota.planName}</h3>
                        <p className="text-xs text-slate-400">{quota.accountLabel}</p>
                      </div>
                      <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                        Resets day {quota.resetDayOfMonth}
                      </span>
                    </div>

                    <div className="space-y-3 pt-2">
                      <MetricBar label="RAM Pool" used={quota.ramUsedMb} limit={quota.ramLimitMb} unit="MB" />
                      <MetricBar label="Storage" used={quota.diskUsedGb} limit={quota.diskLimitGb} unit="GB" decimals={1} />
                      <MetricBar label="Bandwidth" used={quota.bandwidthUsedGb} limit={quota.bandwidthLimitGb} unit="GB" decimals={1} />
                      {quota.buildMinutesLimit > 0 && (
                        <MetricBar label="Build Minutes" used={quota.buildMinutesUsed} limit={quota.buildMinutesLimit} unit="min" />
                      )}
                    </div>

                    <div className="border-t border-slate-800 pt-3 flex items-center justify-between text-xs text-slate-400">
                      <span>Monthly Spend</span>
                      <span className="text-slate-200 font-medium">
                        ${quota.monthlyCostUsd.toFixed(2)} / ${quota.monthlyBudgetUsd.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {activeTab === 'providers' && providers && (
              <section className="space-y-6">
                <div className="grid gap-4 md:grid-cols-3">
                  {Object.entries(providers).map(([name, info]) => (
                    <div key={name} className="ambient-card rounded-2xl p-5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-semibold uppercase text-white">{name}</h3>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            info.connected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {info.connected ? 'Live API' : info.mode}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-400">
                        Configure environment variables in <code className="text-cyan-300">application.yml</code> to enable live polling.
                      </p>
                    </div>
                  ))}
                </div>

                <div className="ambient-card rounded-2xl p-6 space-y-3">
                  <h3 className="text-base font-semibold text-white">AWS EC2 Agent (`15.206.246.11`)</h3>
                  <p className="text-sm text-slate-400">
                    Run <code className="text-cyan-300">agent/ec2-metrics-agent.sh</code> on your EC2 server via cron to stream real-time OS RAM and Disk usage directly to <code className="text-cyan-300">POST /api/agent/ingest</code>.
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
