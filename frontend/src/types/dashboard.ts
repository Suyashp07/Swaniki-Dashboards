export interface ServiceResource {
  id: number;
  name: string;
  role: string;
  provider: 'AWS' | 'Render' | 'Vercel' | string;
  hostLocation: string;
  endpointUrl: string | null;
  planName: string;
  status: 'HEALTHY' | 'DEGRADED' | 'DOWN' | 'UNKNOWN' | string;
  telemetrySource: string;
  latencyMs: number | null;
  httpStatus: number | null;
  liveDetail: string | null;
  latencyHistory: number[];
  ramUsedMb: number | null;
  ramLimitMb: number | null;
  diskUsedGb: number | null;
  diskLimitGb: number | null;
  cpuPercent: number | null;
  bandwidthUsedGb: number | null;
  bandwidthLimitGb: number | null;
  monthlySpendUsd: number | null;
  monthlyBudgetUsd: number | null;
  lastSyncedAt: string | null;
}

export interface Project {
  id: number;
  slug: string;
  name: string;
  description: string;
  environment: string;
  status: string;
  services: ServiceResource[];
}

export interface PlanQuota {
  id: number;
  provider: string;
  accountLabel: string;
  planName: string;
  telemetryConnected: boolean;
  resetDayOfMonth: number;
  ramUsedMb: number | null;
  ramLimitMb: number | null;
  diskUsedGb: number | null;
  diskLimitGb: number | null;
  bandwidthUsedGb: number | null;
  bandwidthLimitGb: number | null;
  buildMinutesUsed: number | null;
  buildMinutesLimit: number | null;
  monthlyCostUsd: number | null;
  monthlyBudgetUsd: number | null;
}

export interface OverviewResponse {
  totalProjects: number;
  totalServices: number;
  healthyServices: number;
  warningServices: number;
  totalRamUsedMb: number | null;
  totalRamLimitMb: number | null;
  totalDiskUsedGb: number | null;
  totalDiskLimitGb: number | null;
  totalMonthlyCostUsd: number | null;
  totalMonthlyBudgetUsd: number | null;
  alerts: string[];
  projects: Project[];
  planQuotas: PlanQuota[];
}

export interface ProviderStatus {
  aws: { connected: boolean; mode: string };
  render: { connected: boolean; mode: string };
  vercel: { connected: boolean; mode: string };
}

export interface ServiceLog {
  id: number;
  projectId: number;
  serviceId: number | null;
  serviceName: string;
  provider: string;
  source: string;
  level: 'INFO' | 'WARN' | 'ERROR' | string;
  httpStatus: number | null;
  latencyMs: number | null;
  message: string;
  createdAt: string;
}
