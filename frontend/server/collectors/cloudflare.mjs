function extractRootDomain(url) {
  if (!url) return '';
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    const parts = host.split('.');
    if (parts.length >= 2) return `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
    return host;
  } catch {
    return '';
  }
}

async function resolveZone(token, domain) {
  const configuredZoneId = process.env.CLOUDFLARE_ZONE_ID || '';
  const url =
    configuredZoneId && !(process.env.CLOUDFLARE_API_TOKEN || '').includes(',')
      ? `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(configuredZoneId.trim())}`
      : `https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(domain)}`;
  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data?.success) return null;
    const zone = Array.isArray(data.result) ? data.result[0] : data.result;
    if (!zone?.id) return null;
    return {
      zoneId: zone.id,
      domain: zone.name || domain,
      status: zone.status || 'active',
      planName: zone.plan?.name || 'Cloudflare',
    };
  } catch {
    return null;
  }
}

async function fetchSslMode(token, zoneId) {
  try {
    const resp = await fetch(`https://api.cloudflare.com/client/v4/zones/${zoneId}/settings/ssl`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return 'unknown';
    const data = await resp.json();
    return data?.result?.value || 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function runCloudflareCollector(store) {
  const raw = process.env.CLOUDFLARE_API_TOKEN || '';
  const tokens = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (tokens.length === 0) return false;

  const projects = store.loadProjects ? await store.loadProjects() : store.getProjects();
  const cfServices = projects
    .flatMap((p) => p.services)
    .filter(
      (s) =>
        String(s.provider).toLowerCase() === 'cloudflare' ||
        String(s.hostLocation || '').toLowerCase().includes('cloudflare') ||
        String(s.endpointUrl || '').toLowerCase().includes('swaniki.com') ||
        String(s.endpointUrl || '').toLowerCase().includes('yashhonda.com')
    );
  if (cfServices.length === 0) return false;

  const end = new Date();
  const start = new Date(end.getTime() - 6 * 24 * 60 * 60 * 1000);
  const endStr = end.toISOString().slice(0, 10);
  const startStr = start.toISOString().slice(0, 10);

  const logs = [];
  let synced = 0;

  const query = `
    query ZoneDailyAnalytics($zoneTag: String!, $start: Date!, $end: Date!) {
      viewer {
        zones(filter: { zoneTag: $zoneTag }) {
          httpRequests1dGroups(
            orderBy: [date_ASC]
            limit: 14
            filter: { date_geq: $start, date_leq: $end }
          ) {
            dimensions { date }
            sum {
              requests
              cachedRequests
              pageViews
              bytes
              cachedBytes
              threats
              countryMap { clientCountryName requests bytes threats }
              responseStatusMap { edgeResponseStatus requests }
            }
            uniq { uniques }
          }
        }
      }
    }
  `;

  for (const service of cfServices) {
    const domain = extractRootDomain(service.endpointUrl);
    if (!domain) continue;

    let zone = null;
    let matchedToken = null;
    for (const token of tokens) {
      const candidate = await resolveZone(token, domain);
      if (candidate) {
        zone = candidate;
        matchedToken = token;
        break;
      }
    }
    if (!zone || !matchedToken) continue;

    try {
      const sslMode = await fetchSslMode(matchedToken, zone.zoneId);
      const resp = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${matchedToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          variables: { zoneTag: zone.zoneId, start: startStr, end: endStr },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!resp.ok) continue;
      const root = await resp.json();
      const groups = root?.data?.viewer?.zones?.[0]?.httpRequests1dGroups || [];

      let visitors7d = 0;
      let pageViews7d = 0;
      let requests7d = 0;
      let cachedRequests7d = 0;
      let bytes7d = 0;
      let cachedBytes7d = 0;
      let threats7d = 0;
      let s2xx = 0, s3xx = 0, s4xx = 0, s5xx = 0;
      let visitorsToday = 0;
      let pageViewsToday = 0;
      let requestsToday = 0;
      let latestDate = endStr;

      const dailyPoints = [];
      const countryAgg = new Map();

      for (const g of groups) {
        const date = g.dimensions?.date || '';
        const sum = g.sum || {};
        const visitors = Number(g.uniq?.uniques || 0);
        const pageViews = Number(sum.pageViews || 0);
        const requests = Number(sum.requests || 0);
        const cachedRequests = Number(sum.cachedRequests || 0);
        const bytes = Number(sum.bytes || 0);
        const cachedBytes = Number(sum.cachedBytes || 0);
        const threats = Number(sum.threats || 0);

        visitors7d += visitors;
        pageViews7d += pageViews;
        requests7d += requests;
        cachedRequests7d += cachedRequests;
        bytes7d += bytes;
        cachedBytes7d += cachedBytes;
        threats7d += threats;

        if (date) {
          latestDate = date;
          visitorsToday = visitors;
          pageViewsToday = pageViews;
          requestsToday = requests;
        }
        dailyPoints.push({ date, visitors, pageViews, requests, cachedRequests, bytes, threats });

        for (const c of sum.countryMap || []) {
          const code = c.clientCountryName;
          if (!code) continue;
          const acc = countryAgg.get(code) || { country: code, requests: 0, bytes: 0, threats: 0 };
          acc.requests += Number(c.requests || 0);
          acc.bytes += Number(c.bytes || 0);
          acc.threats += Number(c.threats || 0);
          countryAgg.set(code, acc);
        }

        for (const st of sum.responseStatusMap || []) {
          const code = Number(st.edgeResponseStatus || 0);
          const cnt = Number(st.requests || 0);
          if (code >= 200 && code < 300) s2xx += cnt;
          else if (code >= 300 && code < 400) s3xx += cnt;
          else if (code >= 400 && code < 500) s4xx += cnt;
          else if (code >= 500) s5xx += cnt;
        }
      }

      const topCountries = Array.from(countryAgg.values())
        .sort((a, b) => b.requests - a.requests)
        .slice(0, 8);

      const cacheHitRatePercent =
        requests7d > 0 ? Math.round((cachedRequests7d * 1000) / requests7d) / 10 : 0;

      await store.upsertDomainAnalytics({
        projectId: service.projectId,
        domain: zone.domain,
        zoneId: zone.zoneId,
        planName: zone.planName,
        zoneStatus: zone.status,
        sslMode,
        visitorsToday,
        visitors7d,
        pageViewsToday,
        pageViews7d,
        requestsToday,
        requests7d,
        cachedRequests7d,
        cacheHitRatePercent,
        bandwidthBytes7d: bytes7d,
        cachedBytes7d,
        threats7d,
        status2xx7d: s2xx,
        status3xx7d: s3xx,
        status4xx7d: s4xx,
        status5xx7d: s5xx,
        dailyPoints,
        topCountries,
        lastSyncedAt: new Date().toISOString(),
      });

      service.bandwidthUsedGb = Math.round((bytes7d / (1024 ** 3)) * 100) / 100;
      await store.saveService(service);

      logs.push({
        projectId: service.projectId,
        serviceId: service.id,
        serviceName: service.name,
        provider: 'Cloudflare',
        source: 'CLOUDFLARE_EDGE',
        level: s5xx > 0 || threats7d > 0 ? 'WARN' : 'INFO',
        message: `${zone.domain} (${zone.planName}): ${visitorsToday} visitors today (${visitors7d} this week), ${pageViews7d} page views, ${requests7d} requests (${Math.round(cacheHitRatePercent)}% cached). Blocked ${threats7d} threats, ${s5xx} 5xx errors.`,
        externalId: `cf:${zone.domain}:${latestDate}:${visitorsToday}:${requestsToday}:${threats7d}`,
      });
      synced++;
    } catch {
      // Ignore single zone error
    }
  }

  if (synced > 0) {
    await store.recordLogs(logs);
  }
  return synced > 0;
}
