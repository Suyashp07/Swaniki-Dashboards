import { Server, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { Project } from '../types/dashboard';
import { MetricBar } from './MetricBar';

const PROVIDER_BADGES: Record<string, string> = {
  AWS: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Render: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  Vercel: 'bg-slate-200/10 text-slate-200 border-slate-400/30',
};

export function ProjectCard({ project }: { project: Project }) {
  const hasWarning = project.services.some((s) => s.status !== 'HEALTHY');

  return (
    <div className="ambient-card rounded-2xl p-6 transition-all duration-300">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-lg font-semibold text-white tracking-tight">{project.name}</h3>
            <span className="rounded-full bg-slate-800/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 border border-slate-700/60">
              {project.environment}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">{project.description}</p>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border ${
            hasWarning
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
          }`}
        >
          {hasWarning ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          {hasWarning ? 'Attention Needed' : 'All Healthy'}
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {project.services.map((service) => (
          <div
            key={service.id}
            className="rounded-xl bg-slate-900/65 p-4 border border-slate-800/80 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-cyan-400 shrink-0" />
                  <span className="text-sm font-medium text-slate-100 leading-snug">{service.name}</span>
                </div>
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                    PROVIDER_BADGES[service.provider] ?? 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {service.provider}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>{service.role}</span>
                <span>•</span>
                <span>{service.hostOrRegion}</span>
                <span>•</span>
                <span className="text-cyan-300/90">{service.planName}</span>
              </div>
            </div>

            <div className="space-y-3">
              {service.ramLimitMb > 0 && (
                <MetricBar label="RAM" used={service.ramUsedMb} limit={service.ramLimitMb} unit="MB" />
              )}
              <MetricBar label="Disk Space" used={service.diskUsedGb} limit={service.diskLimitGb} unit="GB" decimals={1} />
              <MetricBar
                label="Bandwidth"
                used={service.bandwidthUsedGb}
                limit={service.bandwidthLimitGb}
                unit="GB"
                decimals={1}
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-800/70 pt-2.5 text-[11px] text-slate-400">
              <span>CPU Load: <strong className="text-slate-200">{service.cpuPercent.toFixed(1)}%</strong></span>
              <span className={service.status === 'HEALTHY' ? 'text-emerald-400' : 'text-amber-300'}>
                {service.status}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
