function extractHost(url) {
  if (!url) return '';
  try {
    return new URL(url.trim()).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function capitalize(val) {
  if (!val) return val;
  return val.charAt(0).toUpperCase() + val.slice(1);
}

function normalizeLogLevel(rawLevel, message) {
  const low = String(message || '').toLowerCase();
  if (rawLevel === 'error' || rawLevel === 'fatal' || low.includes('error') || low.includes('exception')) {
    return 'ERROR';
  }
  if (rawLevel === 'warn' || rawLevel === 'warning' || low.includes('warn')) {
    return 'WARN';
  }
  return 'INFO';
}

async function getJson(url, token) {
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

export async function runRenderCollector(store) {
  const raw = process.env.RENDER_API_KEY || '';
  const tokens = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (tokens.length === 0) return false;

  const projects = store.loadProjects ? await store.loadProjects() : store.getProjects();
  const allServices = projects.flatMap((p) =>
    p.services.map((s) => ({ ...s, _projectSlug: p.slug }))
  );
  const logs = [];
  let synced = 0;

  for (const token of tokens) {
    const root = await getJson('https://api.render.com/v1/services?limit=20', token);
    if (!Array.isArray(root)) continue;

    for (const item of root) {
      const svc = item.service || {};
      const svcId = svc.id || '';
      const ownerId = svc.ownerId || '';
      const name = svc.name || '';
      if (!name || name.toLowerCase().includes('mini-online-store')) continue;

      const suspended = svc.suspended || 'not_suspended';
      const plan = svc.serviceDetails?.plan || '';
      const region = svc.serviceDetails?.region || '';
      const serviceUrl = svc.serviceDetails?.url || '';
      const renderHost = extractHost(serviceUrl);

      let target = allServices
        .filter((e) => String(e.provider).toLowerCase() === 'render')
        .filter((e) => {
          if (e.name.toLowerCase().includes(name.toLowerCase())) return true;
          if (renderHost && e.endpointUrl) return extractHost(e.endpointUrl) === renderHost;
          return false;
        })
        .sort((a, b) => (a._projectSlug === 'render-workspace' ? 1 : 0) - (b._projectSlug === 'render-workspace' ? 1 : 0))[0];

      if (!target) {
        const renderProj = await store.getOrCreateRenderProject();
        const created = await store.addServiceToProject(renderProj, {
          name,
          role: 'Service',
          provider: 'Render',
          hostLocation: region ? capitalize(region) : 'Render',
          endpointUrl: serviceUrl || null,
          planName: plan ? `Render ${capitalize(plan)}` : 'Render',
          status: suspended === 'suspended' ? 'DOWN' : 'HEALTHY',
          telemetrySource: 'RENDER_API',
          ramLimitMb: plan.toLowerCase() === 'free' ? 512.0 : null,
        });
        target = { ...created, _projectSlug: 'render-workspace' };
        allServices.push(target);
      } else {
        if (plan) target.planName = `Render ${capitalize(plan)}`;
        if (region) target.hostLocation = capitalize(region);
        target.telemetrySource = 'RENDER_API';
      }

      if (suspended === 'suspended') {
        target.status = 'DOWN';
        target.liveDetail = 'Suspended on Render';
      }
      target.lastSyncedAt = new Date().toISOString();
      await store.saveService(target);

      if (svcId) {
        if (ownerId) {
          const logData = await getJson(
            `https://api.render.com/v1/logs?ownerId=${encodeURIComponent(ownerId)}&resource=${encodeURIComponent(svcId)}&limit=25`,
            token
          );
          for (const entry of logData?.logs || []) {
            const msg = String(entry.message || '').trim();
            if (!msg) continue;
            let type = 'app';
            let rawLevel = 'info';
            for (const lbl of entry.labels || []) {
              if (lbl.name === 'type' && lbl.value) type = lbl.value.toLowerCase();
              if (lbl.name === 'level' && lbl.value) rawLevel = lbl.value.toLowerCase();
            }
            const source = type === 'build' ? 'RENDER_BUILD' : type === 'request' ? 'RENDER_HTTP' : 'RENDER_APP';
            logs.push({
              projectId: target.projectId,
              serviceId: target.id,
              serviceName: target.name,
              provider: 'Render',
              source,
              level: normalizeLogLevel(rawLevel, msg),
              message: msg,
              createdAt: entry.timestamp,
              externalId: entry.id ? `render-log:${entry.id}` : null,
            });
          }
        }

        const events = await getJson(
          `https://api.render.com/v1/services/${encodeURIComponent(svcId)}/events?limit=10`,
          token
        );
        if (Array.isArray(events)) {
          for (const it of events) {
            const ev = it.event || {};
            if (!ev.type) continue;
            const d = ev.details || {};
            let msg = `Event: ${ev.type}`;
            if (d.deployStatus) msg += ` (deploy=${d.deployStatus})`;
            else if (d.buildStatus) msg += ` (build=${d.buildStatus})`;
            const low = msg.toLowerCase();
            const level =
              low.includes('fail') || low.includes('crash') || low.includes('oom')
                ? 'ERROR'
                : low.includes('suspend') || low.includes('cancel')
                  ? 'WARN'
                  : 'INFO';
            logs.push({
              projectId: target.projectId,
              serviceId: target.id,
              serviceName: target.name,
              provider: 'Render',
              source: 'RENDER_EVENT',
              level,
              message: msg,
              createdAt: ev.timestamp,
              externalId: ev.id ? `render-event:${ev.id}` : null,
            });
          }
        }

        const deploys = await getJson(
          `https://api.render.com/v1/services/${encodeURIComponent(svcId)}/deploys?limit=8`,
          token
        );
        if (Array.isArray(deploys)) {
          for (const it of deploys) {
            const dep = it.deploy || {};
            if (!dep.id || !dep.status) continue;
            const sha = dep.commit?.id ? dep.commit.id.slice(0, 7) : '';
            const cmsg = String(dep.commit?.message || '').replace(/\n/g, ' ').trim();
            let msg = `Deploy ${dep.status}`;
            if (dep.trigger) msg += ` via ${dep.trigger}`;
            if (sha) msg += ` [${sha}]`;
            if (cmsg) msg += `: ${cmsg}`;
            const level = dep.status.includes('failed')
              ? 'ERROR'
              : dep.status.includes('canceled') || dep.status.includes('deactivated')
                ? 'WARN'
                : 'INFO';
            logs.push({
              projectId: target.projectId,
              serviceId: target.id,
              serviceName: target.name,
              provider: 'Render',
              source: 'RENDER_DEPLOY',
              level,
              message: msg,
              createdAt: dep.finishedAt || dep.updatedAt || dep.createdAt,
              externalId: `render-deploy:${dep.id}:${dep.status}`,
            });
          }
        }
      }
      synced++;
    }
  }

  if (synced > 0) {
    await store.recordLogs(logs);
    await store.saveQuotaPatch('Render', { telemetryConnected: true });
  }
  return synced > 0;
}
