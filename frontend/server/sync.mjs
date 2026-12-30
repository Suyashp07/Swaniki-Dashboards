import { runCloudflareCollector } from './collectors/cloudflare.mjs';
import { runLiveProbes } from './collectors/liveProbe.mjs';
import { runRenderCollector } from './collectors/render.mjs';
import { runVercelCollector } from './collectors/vercel.mjs';

let syncInFlight = null;

export async function runFullSync(store) {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    await Promise.allSettled([
      runLiveProbes(store),
      runRenderCollector(store),
      runVercelCollector(store),
      runCloudflareCollector(store),
    ]);
    store.lastSyncedAt = Date.now();
  })().finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

export async function ensureFreshData(store, maxAgeMs = 60_000) {
  const age = Date.now() - (store.lastSyncedAt || 0);
  if (!store.lastSyncedAt || age > maxAgeMs) {
    await runFullSync(store);
  }
}
