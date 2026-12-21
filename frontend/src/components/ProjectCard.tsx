import type { Project } from '../types/dashboard';
import { MetricBar } from './MetricBar';
import { LatencySparkline } from './LatencySparkline';

const STATUS_DOT: Record<string, string> = {
  HEALTHY: 'bg-emerald-500',
  DEGRADED: 'bg-amber-500',
  DOWN: 'bg-red-600',
  UNKNOWN: 'bg-slate-300',
};

export function ProjectCard({ project }: { project: Project }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">{project.name}</h3>
          <p className="text-xs text-slate-500">{project.description}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {project.services.map((s) => (
            <span
              key={s.id}
              title={`${s.name}: ${s.status}`}
              className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s.status] ?? STATUS_DOT.UNKNOWN}`}
            />
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {project.services.map((service) => (
          <div
            key={service.id}
            className="rounded-lg border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${STATUS_DOT[service.status] ?? STATUS_DOT.UNKNOWN}`} />
                <div>
                  <p className="text-sm font-medium text-slate-900">{service.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {service.planName}
                    {service.liveDetail ? ` • ${service.liveDetail}` : ''}
                  </p>
                </div>
              </div>
              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                {service.provider}
              </span>
            </div>

            <LatencySparkline points={service.latencyHistory} status={service.status} />

            <div className="space-y-2">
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
