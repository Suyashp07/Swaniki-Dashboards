import type { Project, ServiceResource } from '../types/dashboard';
import { MetricBar } from './MetricBar';
import { RadialGauge } from './RadialGauge';

interface ProjectsVisualTabProps {
  projects: Project[];
  onSelectProject: (projectId: number) => void;
}

const STATUS_DOT: Record<string, string> = {
  HEALTHY: 'bg-emerald-500',
  DEGRADED: 'bg-amber-500',
  DOWN: 'bg-red-600',
  UNKNOWN: 'bg-slate-300',
};

function sumPair(
  services: ServiceResource[],
  getUsed: (s: ServiceResource) => number | null,
  getLimit: (s: ServiceResource) => number | null
): { used: number | null; limit: number | null } {
  let used = 0;
  let limit = 0;
  let hasData = false;
  for (const s of services) {
    const u = getUsed(s);
    const l = getLimit(s);
    if (u !== null && l !== null && l > 0) {
      hasData = true;
      used += u;
      limit += l;
    }
  }
  return hasData ? { used, limit } : { used: null, limit: null };
}

export function ProjectsVisualTab({ projects, onSelectProject }: ProjectsVisualTabProps) {
  return (
    <div className="space-y-4">
      {projects.map((project) => {
        const total = project.services.length;
        const healthy = project.services.filter((s) => s.status === 'HEALTHY').length;
        const ram = sumPair(project.services, (s) => s.ramUsedMb, (s) => s.ramLimitMb);
        const disk = sumPair(project.services, (s) => s.diskUsedGb, (s) => s.diskLimitGb);
        const bandwidth = sumPair(
          project.services,
          (s) => s.bandwidthUsedGb,
          (s) => s.bandwidthLimitGb
        );

        return (
          <div
            key={project.id}
            onClick={() => onSelectProject(project.id)}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 cursor-pointer transition hover:border-slate-300"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">{project.name}</h3>
              <div className="flex items-center gap-1.5">
                {project.services.map((s) => (
                  <span
                    key={s.id}
                    title={s.status}
                    className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s.status] ?? STATUS_DOT.UNKNOWN}`}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 place-items-center">
              <RadialGauge label="Services Healthy" used={healthy} limit={total} variant="health" />
              <RadialGauge label="RAM Used" used={ram.used} limit={ram.limit} />
              <RadialGauge label="Disk Used" used={disk.used} limit={disk.limit} />
              <RadialGauge label="Bandwidth Used" used={bandwidth.used} limit={bandwidth.limit} />
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 pt-2 border-t border-slate-100">
              {project.services.map((service) => (
                <div
                  key={service.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          STATUS_DOT[service.status] ?? STATUS_DOT.UNKNOWN
                        }`}
                      />
                      <span className="text-xs font-medium text-slate-800 truncate">
                        {service.name}
                      </span>
                    </div>
                  </div>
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
        );
      })}
    </div>
  );
}
