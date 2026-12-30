import pg from 'pg';
import { INITIAL_PLAN_QUOTAS, INITIAL_PROJECTS } from './seedData.mjs';

const { Pool } = pg;
const MAX_RETAINED_LOGS = 2500;

function computeProjectStatus(services) {
  if (!services || services.length === 0) return 'UNKNOWN';
  const downCount = services.filter((s) => String(s.status).toUpperCase() === 'DOWN').length;
  const degradedCount = services.filter((s) => String(s.status).toUpperCase() === 'DEGRADED').length;
  const healthyCount = services.filter((s) => String(s.status).toUpperCase() === 'HEALTHY').length;
  if (downCount === services.length) return 'DOWN';
  if (downCount > 0 || degradedCount > 0) return 'DEGRADED';
  if (healthyCount > 0) return 'HEALTHY';
  return 'UNKNOWN';
}

function parseLatencyHistory(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return String(raw)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n));
}

function normalizeAgentLevel(rawLevel, message) {
  if (rawLevel) {
    const upper = String(rawLevel).trim().toUpperCase();
    if (upper === 'ERROR' || upper === 'WARN' || upper === 'INFO') return upper;
  }
  const low = String(message || '').toLowerCase();
  if (low.includes('error') || low.includes('exception') || low.includes('fatal') || low.includes('fail')) {
    return 'ERROR';
  }
  if (low.includes('warn')) return 'WARN';
  return 'INFO';
}

function parseIsoOrNow(iso) {
  if (!iso) return new Date().toISOString();
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(16);
}

// ---------------------------------------------------------------------------
// In-memory store (used when DATABASE_URL is not configured)
// ---------------------------------------------------------------------------
function createMemoryState() {
  let nextProjectId = 1;
  let nextServiceId = 1;
  let nextQuotaId = 1;
  let nextLogId = 1;

  const projects = INITIAL_PROJECTS.map((p) => {
    const projectId = nextProjectId++;
    return {
      id: projectId,
      slug: p.slug,
      name: p.name,
      description: p.description,
      environment: p.environment,
      status: p.status,
      services: p.services.map((s) => ({
        id: nextServiceId++,
        projectId,
        name: s.name,
        role: s.role,
        provider: s.provider,
        hostLocation: s.hostLocation,
        endpointUrl: s.endpointUrl ?? null,
        planName: s.planName,
        status: 'UNKNOWN',
        telemetrySource: 'UNCONNECTED',
        latencyMs: null,
        httpStatus: null,
        liveDetail: null,
        latencyHistory: '',
        ramUsedMb: null,
        ramLimitMb: s.ramLimitMb ?? null,
        diskUsedGb: null,
        diskLimitGb: s.diskLimitGb ?? null,
        cpuPercent: null,
        bandwidthUsedGb: null,
        bandwidthLimitGb: s.bandwidthLimitGb ?? null,
        monthlySpendUsd: null,
        monthlyBudgetUsd: null,
        lastSyncedAt: null,
      })),
    };
  });

  const planQuotas = INITIAL_PLAN_QUOTAS.map((q) => ({
    id: nextQuotaId++,
    ...q,
  }));

  const logs = [];
  const externalIds = new Set();
  const domainAnalytics = [];

  return {
    storageMode: 'memory',
    lastSyncedAt: 0,
    consecutiveFailures: new Map(),
    getProjects: () => projects,
    getAllServices: () => projects.flatMap((p) => p.services),
    getOrCreateRenderProject() {
      let rp = projects.find((p) => p.slug === 'render-workspace');
      if (!rp) {
        rp = {
          id: nextProjectId++,
          slug: 'render-workspace',
          name: 'Render Account Services',
          description: 'Live services discovered from your Render API key.',
          environment: 'Production',
          status: 'HEALTHY',
          services: [],
        };
        projects.push(rp);
      }
      return rp;
    },
    addServiceToProject(project, serviceData) {
      const svc = {
        id: nextServiceId++,
        projectId: project.id,
        name: serviceData.name,
        role: serviceData.role || 'Service',
        provider: serviceData.provider || 'Render',
        hostLocation: serviceData.hostLocation || 'Render',
        endpointUrl: serviceData.endpointUrl ?? null,
        planName: serviceData.planName || 'Render',
        status: serviceData.status || 'HEALTHY',
        telemetrySource: serviceData.telemetrySource || 'RENDER_API',
        latencyMs: null,
        httpStatus: null,
        liveDetail: null,
        latencyHistory: '',
        ramUsedMb: null,
        ramLimitMb: serviceData.ramLimitMb ?? null,
        diskUsedGb: null,
        diskLimitGb: null,
        cpuPercent: null,
        bandwidthUsedGb: null,
        bandwidthLimitGb: null,
        monthlySpendUsd: null,
        monthlyBudgetUsd: null,
        lastSyncedAt: new Date().toISOString(),
      };
      project.services.push(svc);
      return svc;
    },
    async saveService(svc) {
      return svc;
    },
    async saveQuotaPatch(provider, patch) {
      for (const q of planQuotas) {
        if (q.provider.toLowerCase() === provider.toLowerCase()) {
          Object.assign(q, patch);
        }
      }
    },
    async upsertDomainAnalytics(record) {
      const idx = domainAnalytics.findIndex(
        (d) => d.projectId === record.projectId && d.domain === record.domain
      );
      if (idx >= 0) {
        domainAnalytics[idx] = { ...domainAnalytics[idx], ...record };
      } else {
        domainAnalytics.push({ ...record });
      }
    },
    async recordLogs(entries) {
      for (const entry of entries) {
        if (!entry || !entry.projectId || !entry.message) continue;
        const extId = entry.externalId ? String(entry.externalId).trim().slice(0, 180) : null;
        if (extId && externalIds.has(extId)) continue;
        if (extId) externalIds.add(extId);
        logs.push({
          id: nextLogId++,
          projectId: entry.projectId,
          serviceId: entry.serviceId ?? null,
          serviceName: entry.serviceName || 'System',
          provider: entry.provider || 'System',
          source: entry.source || 'SYSTEM',
          level: entry.level || 'INFO',
          httpStatus: entry.httpStatus ?? null,
          latencyMs: entry.latencyMs ?? null,
          message: String(entry.message).slice(0, 1000),
          createdAt: parseIsoOrNow(entry.createdAt),
          externalId: extId,
        });
      }
      if (logs.length > MAX_RETAINED_LOGS) {
        const excess = logs.length - MAX_RETAINED_LOGS;
        const removed = logs.splice(0, excess);
        for (const r of removed) {
          if (r.externalId) externalIds.delete(r.externalId);
        }
      }
    },
    async getProjectLogs(projectId, serviceId, level, limit = 100) {
      const clamped = Math.max(1, Math.min(Number(limit) || 100, 200));
      return logs
        .filter((l) => l.projectId === Number(projectId))
        .filter((l) => serviceId == null || l.serviceId === Number(serviceId))
        .filter((l) => !level || level.toUpperCase() === 'ALL' || l.level.toUpperCase() === level.toUpperCase())
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id)
        .slice(0, clamped);
    },
    async getRecentLogs(limit = 100) {
      const clamped = Math.max(1, Math.min(Number(limit) || 100, 200));
      return [...logs]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id)
        .slice(0, clamped);
    },
    async getOverview() {
      return buildOverviewResponse(projects, planQuotas, domainAnalytics);
    },
    async ingestAgentMetrics(payload) {
      const hostId = String(payload.hostId || '').toLowerCase();
      const matching = projects
        .flatMap((p) => p.services)
        .filter((s) => (s.hostLocation || '').toLowerCase().includes(hostId));

      const logEntries = [];
      for (const s of matching) {
        s.ramUsedMb = Number(payload.ramUsedMb);
        if (Number(payload.ramTotalMb) > 0) s.ramLimitMb = Number(payload.ramTotalMb);
        s.diskUsedGb = Number(payload.diskUsedGb);
        if (Number(payload.diskTotalGb) > 0) s.diskLimitGb = Number(payload.diskTotalGb);
        s.cpuPercent = Number(payload.cpuPercent);
        s.telemetrySource = 'EC2_AGENT';
        s.lastSyncedAt = new Date().toISOString();

        const ramPct = s.ramLimitMb > 0 ? s.ramUsedMb / s.ramLimitMb : 0;
        const diskPct = s.diskLimitGb > 0 ? s.diskUsedGb / s.diskLimitGb : 0;
        const degraded = ramPct >= 0.8 || diskPct >= 0.8;
        s.status = degraded ? 'DEGRADED' : 'HEALTHY';

        logEntries.push({
          projectId: s.projectId,
          serviceId: s.id,
          serviceName: s.name,
          provider: s.provider,
          source: 'EC2_AGENT',
          level: degraded ? 'WARN' : 'INFO',
          message: `Server ${payload.hostId} is ${degraded ? 'running high on resources' : 'running fine'} (Memory ${Math.round(s.ramUsedMb)}/${Math.round(s.ramLimitMb || 0)} MB, Storage ${s.diskUsedGb.toFixed(1)}/${(s.diskLimitGb || 0).toFixed(1)} GB, CPU ${s.cpuPercent.toFixed(1)}%).`,
        });

        if (Array.isArray(payload.logs)) {
          for (const entry of payload.logs) {
            if (!entry || !entry.message || !String(entry.message).trim()) continue;
            const src = entry.source ? String(entry.source).trim().toUpperCase() : 'EC2_APP';
            const lvl = normalizeAgentLevel(entry.level, entry.message);
            const ts = parseIsoOrNow(entry.timestamp);
            const msg = String(entry.message).trim();
            logEntries.push({
              projectId: s.projectId,
              serviceId: s.id,
              serviceName: s.name,
              provider: s.provider,
              source: src,
              level: lvl,
              message: msg,
              createdAt: ts,
              externalId: `ec2:${payload.hostId}:${src}:${simpleHash(`${ts}:${msg}`)}`,
            });
          }
        }
      }

      if (matching.length > 0) {
        await this.recordLogs(logEntries);
        await this.saveQuotaPatch('AWS', {
          telemetryConnected: true,
          ramUsedMb: Number(payload.ramUsedMb),
          ramLimitMb: Number(payload.ramTotalMb),
          diskUsedGb: Number(payload.diskUsedGb),
          diskLimitGb: Number(payload.diskTotalGb),
        });
      }
      return matching.length;
    },
  };
}

// ---------------------------------------------------------------------------
// PostgreSQL store (used when DATABASE_URL is configured)
// ---------------------------------------------------------------------------
let pgPool = null;
let pgInitPromise = null;

function getPool() {
  if (!pgPool) {
    const connStr = process.env.DATABASE_URL;
    const isLocal = connStr && (connStr.includes('localhost') || connStr.includes('127.0.0.1'));
    pgPool = new Pool({
      connectionString: connStr,
      max: 3,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }
  return pgPool;
}

async function initPgSchema() {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS projects (
      id BIGSERIAL PRIMARY KEY,
      slug VARCHAR(255) UNIQUE NOT NULL,
      name VARCHAR(255) NOT NULL,
      description TEXT NOT NULL,
      environment VARCHAR(100) NOT NULL,
      status VARCHAR(50) NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_resources (
      id BIGSERIAL PRIMARY KEY,
      project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      role VARCHAR(100) NOT NULL,
      provider VARCHAR(100) NOT NULL,
      host_location VARCHAR(255) NOT NULL,
      endpoint_url TEXT,
      plan_name VARCHAR(255) NOT NULL,
      status VARCHAR(50) NOT NULL,
      telemetry_source VARCHAR(100) NOT NULL,
      latency_ms BIGINT,
      http_status INT,
      latency_history TEXT,
      live_detail VARCHAR(255),
      ram_used_mb DOUBLE PRECISION,
      ram_limit_mb DOUBLE PRECISION,
      disk_used_gb DOUBLE PRECISION,
      disk_limit_gb DOUBLE PRECISION,
      cpu_percent DOUBLE PRECISION,
      bandwidth_used_gb DOUBLE PRECISION,
      bandwidth_limit_gb DOUBLE PRECISION,
      monthly_spend_usd DOUBLE PRECISION,
      monthly_budget_usd DOUBLE PRECISION,
      last_synced_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS plan_quotas (
      id BIGSERIAL PRIMARY KEY,
      provider VARCHAR(100) NOT NULL,
      account_label VARCHAR(255) NOT NULL,
      plan_name VARCHAR(255) NOT NULL,
      telemetry_connected BOOLEAN NOT NULL DEFAULT FALSE,
      reset_day_of_month INT NOT NULL DEFAULT 1,
      ram_used_mb DOUBLE PRECISION,
      ram_limit_mb DOUBLE PRECISION,
      disk_used_gb DOUBLE PRECISION,
      disk_limit_gb DOUBLE PRECISION,
      bandwidth_used_gb DOUBLE PRECISION,
      bandwidth_limit_gb DOUBLE PRECISION,
      build_minutes_used INT,
      build_minutes_limit INT,
      monthly_cost_usd DOUBLE PRECISION,
      monthly_budget_usd DOUBLE PRECISION
    );

    CREATE TABLE IF NOT EXISTS service_logs (
      id BIGSERIAL PRIMARY KEY,
      project_id BIGINT NOT NULL,
      service_id BIGINT,
      service_name VARCHAR(255) NOT NULL,
      provider VARCHAR(100) NOT NULL,
      source VARCHAR(100) NOT NULL,
      level VARCHAR(30) NOT NULL,
      http_status INT,
      latency_ms BIGINT,
      message VARCHAR(1000) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL,
      external_id VARCHAR(180) UNIQUE
    );

    CREATE TABLE IF NOT EXISTS domain_analytics (
      id BIGSERIAL PRIMARY KEY,
      project_id BIGINT NOT NULL,
      domain VARCHAR(255) NOT NULL,
      zone_id VARCHAR(100),
      plan_name VARCHAR(100),
      zone_status VARCHAR(50),
      ssl_mode VARCHAR(50),
      visitors_today BIGINT NOT NULL DEFAULT 0,
      visitors_7d BIGINT NOT NULL DEFAULT 0,
      page_views_today BIGINT NOT NULL DEFAULT 0,
      page_views_7d BIGINT NOT NULL DEFAULT 0,
      requests_today BIGINT NOT NULL DEFAULT 0,
      requests_7d BIGINT NOT NULL DEFAULT 0,
      cached_requests_7d BIGINT NOT NULL DEFAULT 0,
      bandwidth_bytes_7d BIGINT NOT NULL DEFAULT 0,
      cached_bytes_7d BIGINT NOT NULL DEFAULT 0,
      threats_7d BIGINT NOT NULL DEFAULT 0,
      status_2xx_7d BIGINT NOT NULL DEFAULT 0,
      status_3xx_7d BIGINT NOT NULL DEFAULT 0,
      status_4xx_7d BIGINT NOT NULL DEFAULT 0,
      status_5xx_7d BIGINT NOT NULL DEFAULT 0,
      daily_points_json TEXT,
      top_countries_json TEXT,
      subdomains_json TEXT,
      last_synced_at TIMESTAMPTZ,
      UNIQUE(project_id, domain)
    );
    ALTER TABLE domain_analytics ADD COLUMN IF NOT EXISTS subdomains_json TEXT;
  `);

  // Seed if empty
  const { rows: projCountRows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM projects');
  if (projCountRows[0].cnt === 0) {
    for (const p of INITIAL_PROJECTS) {
      const { rows } = await pool.query(
        'INSERT INTO projects (slug, name, description, environment, status) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [p.slug, p.name, p.description, p.environment, p.status]
      );
      const pid = rows[0].id;
      for (const s of p.services) {
        await pool.query(
          `INSERT INTO service_resources (project_id, name, role, provider, host_location, endpoint_url, plan_name, status, telemetry_source, ram_limit_mb, disk_limit_gb, bandwidth_limit_gb)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'UNKNOWN','UNCONNECTED',$8,$9,$10)`,
          [pid, s.name, s.role, s.provider, s.hostLocation, s.endpointUrl, s.planName, s.ramLimitMb, s.diskLimitGb, s.bandwidthLimitGb]
        );
      }
    }
    for (const q of INITIAL_PLAN_QUOTAS) {
      await pool.query(
        `INSERT INTO plan_quotas (provider, account_label, plan_name, telemetry_connected, reset_day_of_month, ram_used_mb, ram_limit_mb, disk_used_gb, disk_limit_gb, bandwidth_used_gb, bandwidth_limit_gb, build_minutes_used, build_minutes_limit, monthly_cost_usd, monthly_budget_usd)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [q.provider, q.accountLabel, q.planName, q.telemetryConnected, q.resetDayOfMonth, q.ramUsedMb, q.ramLimitMb, q.diskUsedGb, q.diskLimitGb, q.bandwidthUsedGb, q.bandwidthLimitGb, q.buildMinutesUsed, q.buildMinutesLimit, q.monthlyCostUsd, q.monthlyBudgetUsd]
      );
    }
  }
}

function mapPgService(r) {
  return {
    id: Number(r.id),
    projectId: Number(r.project_id),
    name: r.name,
    role: r.role,
    provider: r.provider,
    hostLocation: r.host_location,
    endpointUrl: r.endpoint_url,
    planName: r.plan_name,
    status: r.status,
    telemetrySource: r.telemetry_source,
    latencyMs: r.latency_ms != null ? Number(r.latency_ms) : null,
    httpStatus: r.http_status != null ? Number(r.http_status) : null,
    liveDetail: r.live_detail,
    latencyHistory: r.latency_history || '',
    ramUsedMb: r.ram_used_mb != null ? Number(r.ram_used_mb) : null,
    ramLimitMb: r.ram_limit_mb != null ? Number(r.ram_limit_mb) : null,
    diskUsedGb: r.disk_used_gb != null ? Number(r.disk_used_gb) : null,
    diskLimitGb: r.disk_limit_gb != null ? Number(r.disk_limit_gb) : null,
    cpuPercent: r.cpu_percent != null ? Number(r.cpu_percent) : null,
    bandwidthUsedGb: r.bandwidth_used_gb != null ? Number(r.bandwidth_used_gb) : null,
    bandwidthLimitGb: r.bandwidth_limit_gb != null ? Number(r.bandwidth_limit_gb) : null,
    monthlySpendUsd: r.monthly_spend_usd != null ? Number(r.monthly_spend_usd) : null,
    monthlyBudgetUsd: r.monthly_budget_usd != null ? Number(r.monthly_budget_usd) : null,
    lastSyncedAt: r.last_synced_at ? new Date(r.last_synced_at).toISOString() : null,
  };
}

function createPgStore() {
  const memHelper = {
    consecutiveFailures: new Map(),
    lastSyncedAt: 0,
  };

  async function ensureInit() {
    if (!pgInitPromise) {
      pgInitPromise = initPgSchema().catch((err) => {
        pgInitPromise = null;
        throw err;
      });
    }
    await pgInitPromise;
  }

  async function loadAllProjects() {
    await ensureInit();
    const pool = getPool();
    const { rows: projRows } = await pool.query('SELECT * FROM projects ORDER BY id ASC');
    const { rows: svcRows } = await pool.query('SELECT * FROM service_resources ORDER BY id ASC');
    const svcByProj = new Map();
    for (const r of svcRows) {
      const s = mapPgService(r);
      if (!svcByProj.has(s.projectId)) svcByProj.set(s.projectId, []);
      svcByProj.get(s.projectId).push(s);
    }
    return projRows.map((p) => ({
      id: Number(p.id),
      slug: p.slug,
      name: p.name,
      description: p.description,
      environment: p.environment,
      status: p.status,
      services: svcByProj.get(Number(p.id)) || [],
    }));
  }

  return {
    storageMode: 'postgres',
    get lastSyncedAt() {
      return memHelper.lastSyncedAt;
    },
    set lastSyncedAt(val) {
      memHelper.lastSyncedAt = val;
    },
    consecutiveFailures: memHelper.consecutiveFailures,
    async loadProjects() {
      return loadAllProjects();
    },
    async getOrCreateRenderProject() {
      await ensureInit();
      const pool = getPool();
      const { rows } = await pool.query("SELECT * FROM projects WHERE slug = 'render-workspace'");
      if (rows.length > 0) return { id: Number(rows[0].id), slug: rows[0].slug, name: rows[0].name };
      const ins = await pool.query(
        `INSERT INTO projects (slug, name, description, environment, status)
         VALUES ('render-workspace', 'Render Account Services', 'Live services discovered from your Render API key.', 'Production', 'HEALTHY')
         RETURNING id, slug, name`
      );
      return { id: Number(ins.rows[0].id), slug: ins.rows[0].slug, name: ins.rows[0].name };
    },
    async addServiceToProject(project, serviceData) {
      await ensureInit();
      const pool = getPool();
      const { rows } = await pool.query(
        `INSERT INTO service_resources (project_id, name, role, provider, host_location, endpoint_url, plan_name, status, telemetry_source, ram_limit_mb, last_synced_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW()) RETURNING *`,
        [
          project.id,
          serviceData.name,
          serviceData.role || 'Service',
          serviceData.provider || 'Render',
          serviceData.hostLocation || 'Render',
          serviceData.endpointUrl ?? null,
          serviceData.planName || 'Render',
          serviceData.status || 'HEALTHY',
          serviceData.telemetrySource || 'RENDER_API',
          serviceData.ramLimitMb ?? null,
        ]
      );
      return mapPgService(rows[0]);
    },
    async saveService(s) {
      await ensureInit();
      const pool = getPool();
      await pool.query(
        `UPDATE service_resources SET
           plan_name=$1, host_location=$2, status=$3, telemetry_source=$4, latency_ms=$5,
           http_status=$6, latency_history=$7, live_detail=$8, ram_used_mb=$9, ram_limit_mb=$10,
           disk_used_gb=$11, disk_limit_gb=$12, cpu_percent=$13, bandwidth_used_gb=$14,
           last_synced_at=$15
         WHERE id=$16`,
        [
          s.planName,
          s.hostLocation,
          s.status,
          s.telemetrySource,
          s.latencyMs,
          s.httpStatus,
          Array.isArray(s.latencyHistory) ? s.latencyHistory.join(',') : s.latencyHistory || '',
          s.liveDetail,
          s.ramUsedMb,
          s.ramLimitMb,
          s.diskUsedGb,
          s.diskLimitGb,
          s.cpuPercent,
          s.bandwidthUsedGb,
          s.lastSyncedAt || new Date().toISOString(),
          s.id,
        ]
      );
      return s;
    },
    async saveQuotaPatch(provider, patch) {
      await ensureInit();
      const pool = getPool();
      const cols = [];
      const vals = [];
      let idx = 1;
      const map = {
        telemetryConnected: 'telemetry_connected',
        ramUsedMb: 'ram_used_mb',
        ramLimitMb: 'ram_limit_mb',
        diskUsedGb: 'disk_used_gb',
        diskLimitGb: 'disk_limit_gb',
      };
      for (const [k, v] of Object.entries(patch)) {
        if (map[k] && v !== undefined) {
          cols.push(`${map[k]}=$${idx++}`);
          vals.push(v);
        }
      }
      if (cols.length === 0) return;
      vals.push(provider);
      await pool.query(`UPDATE plan_quotas SET ${cols.join(', ')} WHERE LOWER(provider)=LOWER($${idx})`, vals);
    },
    async upsertDomainAnalytics(r) {
      await ensureInit();
      const pool = getPool();
      await pool.query(
        `INSERT INTO domain_analytics (
           project_id, domain, zone_id, plan_name, zone_status, ssl_mode,
           visitors_today, visitors_7d, page_views_today, page_views_7d,
           requests_today, requests_7d, cached_requests_7d, bandwidth_bytes_7d,
           cached_bytes_7d, threats_7d, status_2xx_7d, status_3xx_7d, status_4xx_7d,
           status_5xx_7d, daily_points_json, top_countries_json, subdomains_json, last_synced_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
         ON CONFLICT (project_id, domain) DO UPDATE SET
           zone_id=EXCLUDED.zone_id, plan_name=EXCLUDED.plan_name, zone_status=EXCLUDED.zone_status,
           ssl_mode=EXCLUDED.ssl_mode, visitors_today=EXCLUDED.visitors_today, visitors_7d=EXCLUDED.visitors_7d,
           page_views_today=EXCLUDED.page_views_today, page_views_7d=EXCLUDED.page_views_7d,
           requests_today=EXCLUDED.requests_today, requests_7d=EXCLUDED.requests_7d,
           cached_requests_7d=EXCLUDED.cached_requests_7d, bandwidth_bytes_7d=EXCLUDED.bandwidth_bytes_7d,
           cached_bytes_7d=EXCLUDED.cached_bytes_7d, threats_7d=EXCLUDED.threats_7d,
           status_2xx_7d=EXCLUDED.status_2xx_7d, status_3xx_7d=EXCLUDED.status_3xx_7d,
           status_4xx_7d=EXCLUDED.status_4xx_7d, status_5xx_7d=EXCLUDED.status_5xx_7d,
           daily_points_json=EXCLUDED.daily_points_json, top_countries_json=EXCLUDED.top_countries_json,
           subdomains_json=EXCLUDED.subdomains_json,
           last_synced_at=EXCLUDED.last_synced_at`,
        [
          r.projectId, r.domain, r.zoneId, r.planName, r.zoneStatus, r.sslMode,
          r.visitorsToday, r.visitors7d, r.pageViewsToday, r.pageViews7d,
          r.requestsToday, r.requests7d, r.cachedRequests7d, r.bandwidthBytes7d,
          r.cachedBytes7d, r.threats7d, r.status2xx7d, r.status3xx7d, r.status4xx7d,
          r.status5xx7d, JSON.stringify(r.dailyPoints || []), JSON.stringify(r.topCountries || []),
          JSON.stringify(r.subdomains || []),
          r.lastSyncedAt || new Date().toISOString(),
        ]
      );
    },
    async recordLogs(entries) {
      if (!entries || entries.length === 0) return;
      await ensureInit();
      const pool = getPool();
      for (const entry of entries) {
        if (!entry || !entry.projectId || !entry.message) continue;
        const extId = entry.externalId ? String(entry.externalId).trim().slice(0, 180) : null;
        await pool.query(
          `INSERT INTO service_logs (project_id, service_id, service_name, provider, source, level, http_status, latency_ms, message, created_at, external_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (external_id) DO NOTHING`,
          [
            entry.projectId,
            entry.serviceId ?? null,
            entry.serviceName || 'System',
            entry.provider || 'System',
            entry.source || 'SYSTEM',
            entry.level || 'INFO',
            entry.httpStatus ?? null,
            entry.latencyMs ?? null,
            String(entry.message).slice(0, 1000),
            parseIsoOrNow(entry.createdAt),
            extId,
          ]
        );
      }
      await pool.query(
        `DELETE FROM service_logs WHERE id IN (
           SELECT id FROM service_logs ORDER BY id DESC OFFSET $1
         )`,
        [MAX_RETAINED_LOGS]
      );
    },
    async getProjectLogs(projectId, serviceId, level, limit = 100) {
      await ensureInit();
      const pool = getPool();
      const clamped = Math.max(1, Math.min(Number(limit) || 100, 200));
      const conds = ['project_id = $1'];
      const vals = [Number(projectId)];
      let idx = 2;
      if (serviceId != null && !Number.isNaN(Number(serviceId))) {
        conds.push(`service_id = $${idx++}`);
        vals.push(Number(serviceId));
      }
      if (level && level.toUpperCase() !== 'ALL') {
        conds.push(`UPPER(level) = UPPER($${idx++})`);
        vals.push(level);
      }
      vals.push(clamped);
      const { rows } = await pool.query(
        `SELECT * FROM service_logs WHERE ${conds.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT $${idx}`,
        vals
      );
      return rows.map((r) => ({
        id: Number(r.id),
        projectId: Number(r.project_id),
        serviceId: r.service_id != null ? Number(r.service_id) : null,
        serviceName: r.service_name,
        provider: r.provider,
        source: r.source,
        level: r.level,
        httpStatus: r.http_status != null ? Number(r.http_status) : null,
        latencyMs: r.latency_ms != null ? Number(r.latency_ms) : null,
        message: r.message,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    },
    async getRecentLogs(limit = 100) {
      await ensureInit();
      const pool = getPool();
      const clamped = Math.max(1, Math.min(Number(limit) || 100, 200));
      const { rows } = await pool.query(
        'SELECT * FROM service_logs ORDER BY created_at DESC, id DESC LIMIT $1',
        [clamped]
      );
      return rows.map((r) => ({
        id: Number(r.id),
        projectId: Number(r.project_id),
        serviceId: r.service_id != null ? Number(r.service_id) : null,
        serviceName: r.service_name,
        provider: r.provider,
        source: r.source,
        level: r.level,
        httpStatus: r.http_status != null ? Number(r.http_status) : null,
        latencyMs: r.latency_ms != null ? Number(r.latency_ms) : null,
        message: r.message,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    },
    async getOverview() {
      const projects = await loadAllProjects();
      const pool = getPool();
      const { rows: quotaRows } = await pool.query('SELECT * FROM plan_quotas ORDER BY id ASC');
      const { rows: daRows } = await pool.query('SELECT * FROM domain_analytics ORDER BY id ASC');

      const quotas = quotaRows.map((q) => ({
        id: Number(q.id),
        provider: q.provider,
        accountLabel: q.account_label,
        planName: q.plan_name,
        telemetryConnected: Boolean(q.telemetry_connected),
        resetDayOfMonth: Number(q.reset_day_of_month),
        ramUsedMb: q.ram_used_mb != null ? Number(q.ram_used_mb) : null,
        ramLimitMb: q.ram_limit_mb != null ? Number(q.ram_limit_mb) : null,
        diskUsedGb: q.disk_used_gb != null ? Number(q.disk_used_gb) : null,
        diskLimitGb: q.disk_limit_gb != null ? Number(q.disk_limit_gb) : null,
        bandwidthUsedGb: q.bandwidth_used_gb != null ? Number(q.bandwidth_used_gb) : null,
        bandwidthLimitGb: q.bandwidth_limit_gb != null ? Number(q.bandwidth_limit_gb) : null,
        buildMinutesUsed: q.build_minutes_used != null ? Number(q.build_minutes_used) : null,
        buildMinutesLimit: q.build_minutes_limit != null ? Number(q.build_minutes_limit) : null,
        monthlyCostUsd: q.monthly_cost_usd != null ? Number(q.monthly_cost_usd) : null,
        monthlyBudgetUsd: q.monthly_budget_usd != null ? Number(q.monthly_budget_usd) : null,
      }));

      const domainAnalytics = daRows.map((e) => {
        let dailyPoints = [];
        let topCountries = [];
        let subdomains = [];
        try { dailyPoints = JSON.parse(e.daily_points_json || '[]'); } catch {}
        try { topCountries = JSON.parse(e.top_countries_json || '[]'); } catch {}
        try { subdomains = JSON.parse(e.subdomains_json || '[]'); } catch {}
        const req7d = Number(e.requests_7d || 0);
        const cached7d = Number(e.cached_requests_7d || 0);
        return {
          projectId: Number(e.project_id),
          domain: e.domain,
          zoneId: e.zone_id,
          planName: e.plan_name,
          zoneStatus: e.zone_status,
          sslMode: e.ssl_mode,
          visitorsToday: Number(e.visitors_today || 0),
          visitors7d: Number(e.visitors_7d || 0),
          pageViewsToday: Number(e.page_views_today || 0),
          pageViews7d: Number(e.page_views_7d || 0),
          requestsToday: Number(e.requests_today || 0),
          requests7d: req7d,
          cachedRequests7d: cached7d,
          cacheHitRatePercent: req7d > 0 ? Math.round((cached7d * 1000) / req7d) / 10 : 0,
          bandwidthBytes7d: Number(e.bandwidth_bytes_7d || 0),
          cachedBytes7d: Number(e.cached_bytes_7d || 0),
          threats7d: Number(e.threats_7d || 0),
          status2xx7d: Number(e.status_2xx_7d || 0),
          status3xx7d: Number(e.status_3xx_7d || 0),
          status4xx7d: Number(e.status_4xx_7d || 0),
          status5xx7d: Number(e.status_5xx_7d || 0),
          dailyPoints,
          topCountries,
          subdomains,
          lastSyncedAt: e.last_synced_at ? new Date(e.last_synced_at).toISOString() : null,
        };
      });

      return buildOverviewResponse(projects, quotas, domainAnalytics);
    },
    async ingestAgentMetrics(payload) {
      const projects = await loadAllProjects();
      const hostId = String(payload.hostId || '').toLowerCase();
      const matching = projects
        .flatMap((p) => p.services)
        .filter((s) => (s.hostLocation || '').toLowerCase().includes(hostId));

      const logEntries = [];
      for (const s of matching) {
        s.ramUsedMb = Number(payload.ramUsedMb);
        if (Number(payload.ramTotalMb) > 0) s.ramLimitMb = Number(payload.ramTotalMb);
        s.diskUsedGb = Number(payload.diskUsedGb);
        if (Number(payload.diskTotalGb) > 0) s.diskLimitGb = Number(payload.diskTotalGb);
        s.cpuPercent = Number(payload.cpuPercent);
        s.telemetrySource = 'EC2_AGENT';
        s.lastSyncedAt = new Date().toISOString();

        const ramPct = s.ramLimitMb > 0 ? s.ramUsedMb / s.ramLimitMb : 0;
        const diskPct = s.diskLimitGb > 0 ? s.diskUsedGb / s.diskLimitGb : 0;
        const degraded = ramPct >= 0.8 || diskPct >= 0.8;
        s.status = degraded ? 'DEGRADED' : 'HEALTHY';
        await this.saveService(s);

        logEntries.push({
          projectId: s.projectId,
          serviceId: s.id,
          serviceName: s.name,
          provider: s.provider,
          source: 'EC2_AGENT',
          level: degraded ? 'WARN' : 'INFO',
          message: `Server ${payload.hostId} is ${degraded ? 'running high on resources' : 'running fine'} (Memory ${Math.round(s.ramUsedMb)}/${Math.round(s.ramLimitMb || 0)} MB, Storage ${s.diskUsedGb.toFixed(1)}/${(s.diskLimitGb || 0).toFixed(1)} GB, CPU ${s.cpuPercent.toFixed(1)}%).`,
        });

        if (Array.isArray(payload.logs)) {
          for (const entry of payload.logs) {
            if (!entry || !entry.message || !String(entry.message).trim()) continue;
            const src = entry.source ? String(entry.source).trim().toUpperCase() : 'EC2_APP';
            const lvl = normalizeAgentLevel(entry.level, entry.message);
            const ts = parseIsoOrNow(entry.timestamp);
            const msg = String(entry.message).trim();
            logEntries.push({
              projectId: s.projectId,
              serviceId: s.id,
              serviceName: s.name,
              provider: s.provider,
              source: src,
              level: lvl,
              message: msg,
              createdAt: ts,
              externalId: `ec2:${payload.hostId}:${src}:${simpleHash(`${ts}:${msg}`)}`,
            });
          }
        }
      }

      if (matching.length > 0) {
        await this.recordLogs(logEntries);
        await this.saveQuotaPatch('AWS', {
          telemetryConnected: true,
          ramUsedMb: Number(payload.ramUsedMb),
          ramLimitMb: Number(payload.ramTotalMb),
          diskUsedGb: Number(payload.diskUsedGb),
          diskLimitGb: Number(payload.diskTotalGb),
        });
      }
      return matching.length;
    },
  };
}

function buildOverviewResponse(projects, quotas, domainAnalytics) {
  let totalServices = 0;
  let healthyServices = 0;
  let warningServices = 0;
  let totalRamUsed = 0;
  let totalRamLimit = 0;
  let hasRam = false;
  let totalDiskUsed = 0;
  let totalDiskLimit = 0;
  let hasDisk = false;
  const alerts = [];

  const projectDtos = projects.map((p) => {
    const svcDtos = p.services.map((s) => {
      totalServices++;
      const st = String(s.status || '').toUpperCase();
      if (st === 'HEALTHY') {
        healthyServices++;
      } else if (st === 'DEGRADED' || st === 'DOWN') {
        warningServices++;
        alerts.push(`${s.name} (${s.provider}) is ${s.status}`);
      }
      if (s.ramUsedMb != null && s.ramLimitMb != null && s.ramLimitMb > 0) {
        hasRam = true;
        totalRamUsed += s.ramUsedMb;
        totalRamLimit += s.ramLimitMb;
        if (s.ramUsedMb / s.ramLimitMb >= 0.8) {
          alerts.push(`${s.name} (${s.provider}) RAM >= 80%`);
        }
      }
      if (s.diskUsedGb != null && s.diskLimitGb != null && s.diskLimitGb > 0) {
        hasDisk = true;
        totalDiskUsed += s.diskUsedGb;
        totalDiskLimit += s.diskLimitGb;
        if (s.diskUsedGb / s.diskLimitGb >= 0.8) {
          alerts.push(`${s.name} (${s.provider}) Disk >= 80%`);
        }
      }

      return {
        id: s.id,
        name: s.name,
        role: s.role,
        provider: s.provider,
        hostLocation: s.hostLocation,
        endpointUrl: s.endpointUrl ?? null,
        planName: s.planName,
        status: s.status,
        telemetrySource: s.telemetrySource,
        latencyMs: s.latencyMs ?? null,
        httpStatus: s.httpStatus ?? null,
        liveDetail: s.liveDetail ?? null,
        latencyHistory: parseLatencyHistory(s.latencyHistory),
        ramUsedMb: s.ramUsedMb ?? null,
        ramLimitMb: s.ramLimitMb ?? null,
        diskUsedGb: s.diskUsedGb ?? null,
        diskLimitGb: s.diskLimitGb ?? null,
        cpuPercent: s.cpuPercent ?? null,
        bandwidthUsedGb: s.bandwidthUsedGb ?? null,
        bandwidthLimitGb: s.bandwidthLimitGb ?? null,
        monthlySpendUsd: s.monthlySpendUsd ?? null,
        monthlyBudgetUsd: s.monthlyBudgetUsd ?? null,
        lastSyncedAt: s.lastSyncedAt ?? null,
      };
    });

    const pAnalytics = domainAnalytics
      .filter((d) => d.projectId === p.id)
      .map(({ projectId: _pid, ...rest }) => rest);

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: p.description,
      environment: p.environment,
      status: computeProjectStatus(p.services),
      services: svcDtos,
      domainAnalytics: pAnalytics,
    };
  });

  const hasCost = quotas.some((q) => q.monthlyCostUsd != null);
  const totalCost = quotas.reduce((sum, q) => sum + (q.monthlyCostUsd ?? 0), 0);
  const totalBudget = quotas.reduce((sum, q) => sum + (q.monthlyBudgetUsd ?? 0), 0);

  return {
    totalProjects: projectDtos.length,
    totalServices,
    healthyServices,
    warningServices,
    totalRamUsedMb: hasRam ? totalRamUsed : null,
    totalRamLimitMb: hasRam ? totalRamLimit : null,
    totalDiskUsedGb: hasDisk ? totalDiskUsed : null,
    totalDiskLimitGb: hasDisk ? totalDiskLimit : null,
    totalMonthlyCostUsd: hasCost ? totalCost : null,
    totalMonthlyBudgetUsd: totalBudget > 0 ? totalBudget : null,
    alerts,
    projects: projectDtos,
    planQuotas: quotas,
  };
}

let cachedStore = null;

export function getStore() {
  if (!cachedStore) {
    cachedStore = process.env.DATABASE_URL ? createPgStore() : createMemoryState();
  }
  return cachedStore;
}
