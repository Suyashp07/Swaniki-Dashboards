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

export interface DomainDailyPoint {
  date: string;
  visitors: number;
  pageViews: number;
  requests: number;
  cachedRequests: number;
  bytes: number;
  cachedBytes?: number;
  threats: number;
  status2xx?: number;
  status3xx?: number;
  status4xx?: number;
  status5xx?: number;
  countries?: DomainCountryTraffic[];
}

export interface DomainCountryTraffic {
  country: string;
  requests: number;
  bytes: number;
  threats: number;
}

export interface DomainSubdomainTraffic {
  host: string;
  requests: number;
}

export interface DomainAnalytics {
  domain: string;
  zoneId: string;
  planName: string;
  zoneStatus: string;
  sslMode: string;
  visitorsToday: number;
  visitors7d: number;
  pageViewsToday: number;
  pageViews7d: number;
  requestsToday: number;
  requests7d: number;
  cachedRequests7d: number;
  cacheHitRatePercent: number;
  bandwidthBytes7d: number;
  cachedBytes7d: number;
  threats7d: number;
  status2xx7d: number;
  status3xx7d: number;
  status4xx7d: number;
  status5xx7d: number;
  dailyPoints: DomainDailyPoint[];
  topCountries: DomainCountryTraffic[];
  subdomains?: DomainSubdomainTraffic[];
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
  domainAnalytics?: DomainAnalytics[];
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
  cloudflare?: { connected: boolean; mode: string };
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
