export interface ServiceResource {
  id: number;
  name: string;
  role: string;
  provider: 'AWS' | 'Render' | 'Vercel' | string;
  hostOrRegion: string;
  planName: string;
  status: 'HEALTHY' | 'WARNING' | 'CRITICAL' | string;
  ramUsedMb: number;
  ramLimitMb: number;
  diskUsedGb: number;
  diskLimitGb: number;
  cpuPercent: number;
  bandwidthUsedGb: number;
  bandwidthLimitGb: number;
  monthlySpendUsd: number;
  monthlyBudgetUsd: number;
  lastSyncedAt: string;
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
  resetDayOfMonth: number;
  ramUsedMb: number;
  ramLimitMb: number;
  diskUsedGb: number;
  diskLimitGb: number;
  bandwidthUsedGb: number;
  bandwidthLimitGb: number;
  buildMinutesUsed: number;
  buildMinutesLimit: number;
  monthlyCostUsd: number;
  monthlyBudgetUsd: number;
}

export interface OverviewResponse {
  totalProjects: number;
  totalServices: number;
  healthyServices: number;
  warningServices: number;
  totalRamUsedMb: number;
  totalRamLimitMb: number;
  totalDiskUsedGb: number;
  totalDiskLimitGb: number;
  totalMonthlyCostUsd: number;
  totalMonthlyBudgetUsd: number;
  alerts: string[];
  projects: Project[];
  planQuotas: PlanQuota[];
}

export interface ProviderStatus {
  aws: { connected: boolean; mode: string };
  render: { connected: boolean; mode: string };
  vercel: { connected: boolean; mode: string };
}
