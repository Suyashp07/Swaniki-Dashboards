import type { OverviewResponse, ProviderStatus, ServiceLog } from '../types/dashboard';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api';

export async function fetchOverview(): Promise<OverviewResponse> {
  const res = await fetch(`${API_BASE}/overview?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to fetch overview (${res.status})`);
  }
  return res.json();
}

export async function triggerLiveSync(): Promise<OverviewResponse> {
  const res = await fetch(`${API_BASE}/sync`, { method: 'POST', cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to sync live probes (${res.status})`);
  }
  return res.json();
}

export async function fetchProviderStatus(): Promise<ProviderStatus> {
  const res = await fetch(`${API_BASE}/providers/status?_t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to fetch provider status (${res.status})`);
  }
  return res.json();
}

export async function fetchProjectLogs(
  projectId: number,
  options?: { serviceId?: number; level?: string; limit?: number }
): Promise<ServiceLog[]> {
  const params = new URLSearchParams();
  if (options?.serviceId != null) params.set('serviceId', String(options.serviceId));
  if (options?.level && options.level !== 'ALL') params.set('level', options.level);
  if (options?.limit != null) params.set('limit', String(options.limit));
  params.set('_t', String(Date.now()));

  const res = await fetch(`${API_BASE}/projects/${projectId}/logs?${params.toString()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch project logs (${res.status})`);
  }
  return res.json();
}
