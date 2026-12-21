import type { OverviewResponse, ProviderStatus } from '../types/dashboard';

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
