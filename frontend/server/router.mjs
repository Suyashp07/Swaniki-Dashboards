import { getStore } from './store.mjs';
import { ensureFreshData, runFullSync } from './sync.mjs';

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Swaniki-Agent-Key, Authorization');
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) return JSON.parse(req.body);
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function getProviderStatusPayload() {
  const renderConnected = Boolean((process.env.RENDER_API_KEY || '').trim());
  const vercelConnected = Boolean((process.env.VERCEL_TOKEN || '').trim());
  const cloudflareConnected = Boolean((process.env.CLOUDFLARE_API_TOKEN || '').trim());
  const awsEnabled = String(process.env.AWS_COLLECTOR_ENABLED || 'false').toLowerCase() === 'true';

  return {
    aws: { connected: awsEnabled, mode: awsEnabled ? 'CloudWatch API' : 'Live Probe + EC2 Agent' },
    render: { connected: renderConnected, mode: renderConnected ? 'Render API' : 'Live Probe (Needs RENDER_API_KEY)' },
    vercel: { connected: vercelConnected, mode: vercelConnected ? 'Vercel API' : 'Live Probe (Needs VERCEL_TOKEN)' },
    cloudflare: { connected: cloudflareConnected, mode: cloudflareConnected ? 'Cloudflare GraphQL Analytics' : 'Needs CLOUDFLARE_API_TOKEN' },
  };
}

export async function handleApiRequest(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Swaniki-Agent-Key, Authorization');
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
  const store = getStore();

  try {
    // GET /api/health
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        message: 'hello ankit',
        runtime: 'node-vercel',
        storage: store.storageMode,
      });
    }

    // GET /api/providers/status
    if (pathname === '/api/providers/status' && req.method === 'GET') {
      return sendJson(res, 200, getProviderStatusPayload());
    }

    // GET /api/overview
    if (pathname === '/api/overview' && req.method === 'GET') {
      await ensureFreshData(store, 60_000);
      const overview = await store.getOverview();
      return sendJson(res, 200, overview);
    }

    // POST /api/sync
    if (pathname === '/api/sync' && req.method === 'POST') {
      await runFullSync(store);
      const overview = await store.getOverview();
      return sendJson(res, 200, overview);
    }

    // GET /api/logs
    if (pathname === '/api/logs' && req.method === 'GET') {
      await ensureFreshData(store, 60_000);
      const limit = Number(parsedUrl.searchParams.get('limit') || 100);
      const logs = await store.getRecentLogs(limit);
      return sendJson(res, 200, logs);
    }

    // GET /api/projects/:projectId/logs
    const projectLogsMatch = pathname.match(/^\/api\/projects\/(\d+)\/logs$/);
    if (projectLogsMatch && req.method === 'GET') {
      await ensureFreshData(store, 60_000);
      const projectId = Number(projectLogsMatch[1]);
      const serviceIdRaw = parsedUrl.searchParams.get('serviceId');
      const serviceId = serviceIdRaw ? Number(serviceIdRaw) : null;
      const level = parsedUrl.searchParams.get('level') || null;
      const limit = Number(parsedUrl.searchParams.get('limit') || 100);
      const logs = await store.getProjectLogs(projectId, serviceId, level, limit);
      return sendJson(res, 200, logs);
    }

    // POST /api/agent/ingest
    if (pathname === '/api/agent/ingest' && req.method === 'POST') {
      const expectedKey = process.env.SWANIKI_AGENT_KEY || 'dev-agent-key';
      const providedKey = req.headers['x-swaniki-agent-key'];
      if (!providedKey || providedKey !== expectedKey) {
        return sendJson(res, 401, { error: 'Invalid agent key' });
      }
      const body = await readJsonBody(req);
      if (!body || !body.hostId) {
        return sendJson(res, 400, { error: 'hostId is required' });
      }
      const updatedServices = await store.ingestAgentMetrics(body);
      return sendJson(res, 200, { updatedServices });
    }

    return sendJson(res, 404, { error: 'Not Found', path: pathname });
  } catch (err) {
    console.error('API error:', err);
    return sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Internal Server Error',
    });
  }
}
