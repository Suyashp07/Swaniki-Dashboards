import { Server } from 'lucide-react';
import type { Project } from '../types/dashboard';
import { MetricBar } from './MetricBar';
import { LatencySparkline } from './LatencySparkline';

const PROVIDER_BADGES: Record<string, string> = {
  AWS: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Render: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  Vercel: 'bg-slate-200/10 text-slate-200 border-slate-400/30',
};

const STATUS_ORB: Record<string, string> = {
  HEALTHY: 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.75)]',
  DEGRADED: 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.75)]',
  DOWN: 'bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.85)]',
  UNKNOWN: 'bg-slate-500',
};

export function ProjectCard({ project }: { project: Project }) {
  return (
    <div className="ambient-card rounded-2xl p-6 transition-all duration-300">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <h3 className="text-lg font-semibold text-white tracking-tight">{project.name}</h3>
          <p className="mt-0.5 text-xs text-slate-400">{project.description}</p>
        </div>

        <div className="flex items-center gap-2">
          {project.services.map((s) => (
            <span
              key={s.id}
              title={`${s.name}: ${s.status}`}
              className={`h-2.5 w-2.5 rounded-full ${STATUS_ORB[s.status] ?? STATUS_ORB.UNKNOWN}`}
            />
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {project.services.map((service) => (
          <div
            key={service.id}
            className="rounded-xl bg-slate-900/65 p-4 border border-slate-800/80 flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${STATUS_ORB[service.status] ?? STATUS_ORB.UNKNOWN}`} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <Server className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span className="text-sm font-medium text-slate-100 leading-snug">{service.name}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{service.planName}</p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  PROVIDER_BADGES[service.provider] ?? 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {service.provider}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Live Pulse</span>
                <span className="text-slate-300">{service.status}</span>
              </div>
              <LatencySparkline points={service.latencyHistory} status={service.status} />
            </div>

            <div className="space-y-2.5">
              <MetricBar label="RAM" used={service.ramUsedMb} limit={service.ramLimitMb} />
              <MetricBar label="Disk" used={service.diskUsedGb} limit={service.diskLimitGb} />
              <MetricBar label="Bandwidth" used={service.bandwidthUsedGb} limit={service.bandwidthLimitGb} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
