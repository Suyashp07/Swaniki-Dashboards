export async function runVercelCollector(store) {
  const token = (process.env.VERCEL_TOKEN || '').trim();
  if (!token) return false;

  try {
    const resp = await fetch('https://api.vercel.com/v6/deployments?limit=20', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return false;
    const data = await resp.json();
    const deployments = data?.deployments || [];

    const projects = store.loadProjects ? await store.loadProjects() : store.getProjects();
    const vercelServices = projects
      .flatMap((p) => p.services.map((s) => ({ ...s, _projectSlug: p.slug })))
      .filter((s) => String(s.provider).toLowerCase() === 'vercel');

    const logs = [];
    for (const dep of deployments) {
      const uid = dep.uid || '';
      const name = (dep.name || '').toLowerCase();
      const state = dep.state || dep.readyState || '';
      if (!uid || !name) continue;

      const target = vercelServices.find(
        (s) =>
          s.name.toLowerCase().includes(name.replace(/-/g, ' ')) ||
          s._projectSlug.toLowerCase().includes(name) ||
          (name.includes('attendance') && s.name.toLowerCase().includes('attendance')) ||
          (name.includes('vibe') && s.name.toLowerCase().includes('vibe')) ||
          (name.includes('crm') && s.name.toLowerCase().includes('crm'))
      );
      if (!target) continue;

      target.telemetrySource = 'VERCEL_API';
      target.lastSyncedAt = new Date().toISOString();
      if (state.toUpperCase() === 'ERROR') {
        target.status = 'DOWN';
        target.liveDetail = 'Vercel deploy failed';
      }
      await store.saveService(target);

      const branch = dep.meta?.githubCommitRef || '';
      const cmsg = String(dep.meta?.githubCommitMessage || '').replace(/\n/g, ' ').trim();
      let msg = `Vercel deploy ${state} (${dep.target || 'preview'})`;
      if (branch) msg += ` [${branch}]`;
      if (cmsg) msg += `: ${cmsg}`;

      logs.push({
        projectId: target.projectId,
        serviceId: target.id,
        serviceName: target.name,
        provider: 'Vercel',
        source: 'VERCEL_DEPLOY',
        level: state.toUpperCase() === 'ERROR' ? 'ERROR' : state.toUpperCase() === 'CANCELED' ? 'WARN' : 'INFO',
        message: msg,
        createdAt: dep.created ? new Date(dep.created).toISOString() : new Date().toISOString(),
        externalId: `vercel-deploy:${uid}:${state}`,
      });
    }

    await store.recordLogs(logs);
    await store.saveQuotaPatch('Vercel', { telemetryConnected: true });
    return true;
  } catch {
    return false;
  }
}
