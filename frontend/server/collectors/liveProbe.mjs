const MAX_HISTORY = 12;
const DEFAULT_TIMEOUT_MS = 12000;
const RENDER_FREE_TIMEOUT_MS = 15000;
const FAILURES_BEFORE_DOWN = 2;
const SLOW_THRESHOLD_MS = 10000;

function isRenderFree(service) {
  const provider = String(service.provider || '').toLowerCase();
  const plan = String(service.planName || '').toLowerCase();
  const url = String(service.endpointUrl || '').toLowerCase();
  return (provider === 'render' || url.includes('.onrender.com')) && plan.includes('free');
}

function formatSeconds(ms) {
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${ms}ms`;
}

function appendHistory(existing, latest) {
  const items = String(existing || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  items.push(String(latest));
  return items.slice(-MAX_HISTORY).join(',');
}

function applyHealthPayload(service, body) {
  if (!body || !body.trim().startsWith('{')) {
    service.liveDetail = 'Online';
    return;
  }
  try {
    const json = JSON.parse(body);
    if (typeof json.memoryMb === 'number') {
      service.ramUsedMb = json.memoryMb;
      if (typeof json.memoryLimitMb === 'number') {
        service.ramLimitMb = json.memoryLimitMb;
      }
    }
    if (json.dbMode) {
      service.liveDetail = json.ok ? `DB: ${json.dbMode} OK` : `DB: ${json.code || 'ERROR'}`;
      return;
    }
    if (json.engine && json.status) {
      service.liveDetail = `${json.engine}: ${json.status}`;
      return;
    }
    if (json.service && json.ok) {
      service.liveDetail = 'API OK';
      return;
    }
  } catch {
    // Generic online
  }
  service.liveDetail = 'Online';
}

function buildExtras(service) {
  const parts = [];
  if (service.liveDetail && service.liveDetail !== 'Online') parts.push(service.liveDetail);
  if (service.ramUsedMb != null) parts.push(`Memory: ${Math.round(service.ramUsedMb)} MB`);
  return parts.length > 0 ? ` — ${parts.join(', ')}` : '';
}

async function probeSingle(service, consecutiveFailures) {
  const renderFree = isRenderFree(service);
  const timeoutMs = renderFree ? RENDER_FREE_TIMEOUT_MS : DEFAULT_TIMEOUT_MS;
  const start = Date.now();

  try {
    const resp = await fetch(service.endpointUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Math.max(1, Date.now() - start);
    const code = resp.status;
    const body = await resp.text();
    const renderRouting = (resp.headers.get('x-render-routing') || '').toLowerCase();

    service.httpStatus = code;
    service.latencyMs = latencyMs;
    service.lastSyncedAt = new Date().toISOString();
    service.latencyHistory = appendHistory(service.latencyHistory, latencyMs);
    applyHealthPayload(service, body);

    if (service.telemetrySource === 'UNCONNECTED') {
      service.telemetrySource = 'LIVE_PROBE';
    }

    const renderSuspended =
      renderRouting === 'suspend-by-user' || body.includes('Service Suspended');

    let level;
    let message;
    if (renderSuspended) {
      service.status = 'DOWN';
      service.liveDetail = 'Suspended on Render';
      level = 'ERROR';
      message = `Service is suspended on Render (HTTP ${code}). Resume it in the Render dashboard.`;
    } else if (code >= 200 && code < 400) {
      const priorFailures = consecutiveFailures.get(service.id) || 0;
      consecutiveFailures.delete(service.id);
      if (renderFree && (latencyMs > SLOW_THRESHOLD_MS || priorFailures > 0)) {
        service.status = 'HEALTHY';
        service.liveDetail = 'Online (woke up from sleep)';
        level = 'INFO';
        message = `Woke up and replied in ${formatSeconds(latencyMs)}${buildExtras(service)}.`;
      } else if (latencyMs > SLOW_THRESHOLD_MS) {
        service.status = 'DEGRADED';
        level = 'WARN';
        message = `Running slowly. Replied in ${formatSeconds(latencyMs)}${buildExtras(service)}.`;
      } else {
        service.status = 'HEALTHY';
        level = 'INFO';
        message = `Running normally. Replied in ${formatSeconds(latencyMs)}${buildExtras(service)}.`;
      }
    } else if (renderFree && (code === 502 || code === 503 || code === 504)) {
      const failures = (consecutiveFailures.get(service.id) || 0) + 1;
      consecutiveFailures.set(service.id, failures);
      if (failures < FAILURES_BEFORE_DOWN) {
        service.status = 'DEGRADED';
        service.liveDetail = 'Waking up from sleep (Render Free)';
        level = 'WARN';
        message = `Service is waking up from sleep or restarting (temporary status ${code} after ${formatSeconds(latencyMs)}).`;
      } else {
        service.status = 'DOWN';
        service.liveDetail = 'Not responding (server error)';
        level = 'ERROR';
        message = `Service is still unavailable after ${failures} checks in a row (server returned ${code} after ${formatSeconds(latencyMs)}).`;
      }
    } else {
      service.status = 'DEGRADED';
      level = 'WARN';
      message = `Replied with HTTP ${code} after ${formatSeconds(latencyMs)}.`;
    }

    return {
      projectId: service.projectId,
      serviceId: service.id,
      serviceName: service.name,
      provider: service.provider,
      source: 'LIVE_PROBE',
      level,
      httpStatus: code,
      latencyMs,
      message,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - start);
    const failures = (consecutiveFailures.get(service.id) || 0) + 1;
    consecutiveFailures.set(service.id, failures);
    const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';

    service.httpStatus = 0;
    service.latencyMs = latencyMs;
    service.lastSyncedAt = new Date().toISOString();

    let level;
    let message;
    if (failures < FAILURES_BEFORE_DOWN) {
      service.liveDetail = renderFree
        ? timedOut
          ? 'Waking up from sleep (Render Free)'
          : 'Temporary connection issue — retrying'
        : timedOut
          ? 'Temporary timeout — retrying'
          : 'Temporary connection issue — retrying';
      service.status = 'DEGRADED';
      level = 'WARN';
      message = renderFree
        ? `Taking longer than usual to wake up (after ${formatSeconds(latencyMs)}). Checking again next check.`
        : `Temporary ${timedOut ? 'timeout' : 'connection issue'} after ${formatSeconds(latencyMs)} — retrying next check.`;
    } else {
      service.liveDetail = timedOut ? 'Not responding (timed out)' : 'Unreachable';
      service.status = 'DOWN';
      level = 'ERROR';
      message = `Still not responding after ${failures} checks in a row (waited ${formatSeconds(latencyMs)}).`;
    }

    return {
      projectId: service.projectId,
      serviceId: service.id,
      serviceName: service.name,
      provider: service.provider,
      source: 'LIVE_PROBE',
      level,
      httpStatus: 0,
      latencyMs,
      message,
    };
  }
}

export async function runLiveProbes(store) {
  const projects = store.loadProjects ? await store.loadProjects() : store.getProjects();
  const services = projects.flatMap((p) => p.services);
  const targets = services.filter((s) => s.endpointUrl && s.endpointUrl.trim());

  const logs = await Promise.all(
    targets.map((s) => probeSingle(s, store.consecutiveFailures))
  );

  for (const s of targets) {
    await store.saveService(s);
  }
  await store.recordLogs(logs.filter(Boolean));

  // Aggregate Render RAM reported by /health endpoints into Render plan quota
  const renderRam = targets
    .filter((s) => String(s.provider).toLowerCase() === 'render' && s.ramUsedMb != null)
    .reduce((sum, s) => sum + s.ramUsedMb, 0);
  if (renderRam > 0) {
    await store.saveQuotaPatch('Render', { ramUsedMb: renderRam });
  }
  return targets.length;
}
