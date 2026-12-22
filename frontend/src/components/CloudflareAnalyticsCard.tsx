import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DomainAnalytics } from '../types/dashboard';

interface CloudflareAnalyticsCardProps {
  analytics: DomainAnalytics;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatCount(n: number): string {
  return n.toLocaleString();
}

export function CloudflareAnalyticsCard({ analytics }: CloudflareAnalyticsCardProps) {
  const totalCountryRequests = analytics.topCountries.reduce((sum, c) => sum + c.requests, 0);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Cloudflare Edge & Visitor Analytics — {analytics.domain}
          </h3>
          <p className="text-xs text-slate-500">
            7-day website traffic, caching efficiency, edge status codes & threat mitigation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
            {analytics.planName}
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
            {analytics.zoneStatus}
          </span>
          <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
            SSL: {analytics.sslMode}
          </span>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Unique Visitors</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatCount(analytics.visitors7d)}
          </span>
          <span className="text-[11px] text-slate-500">
            Today: {formatCount(analytics.visitorsToday)}
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Page Views</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatCount(analytics.pageViews7d)}
          </span>
          <span className="text-[11px] text-slate-500">
            Today: {formatCount(analytics.pageViewsToday)}
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Total Requests</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatCount(analytics.requests7d)}
          </span>
          <span className="text-[11px] text-slate-500">
            Today: {formatCount(analytics.requestsToday)}
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Cache Hit Ratio</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {analytics.cacheHitRatePercent.toFixed(1)}%
          </span>
          <span className="text-[11px] text-slate-500">
            {formatCount(analytics.cachedRequests7d)} cached
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Bandwidth (7d)</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatBytes(analytics.bandwidthBytes7d)}
          </span>
          <span className="text-[11px] text-slate-500">
            Saved: {formatBytes(analytics.cachedBytes7d)}
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Threats & 5xx</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatCount(analytics.threats7d)}
          </span>
          <span className="text-[11px] text-slate-500">
            4xx: {formatCount(analytics.status4xx7d)} • 5xx: {formatCount(analytics.status5xx7d)}
          </span>
        </div>
      </div>

      {/* Charts & Breakdown */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-700">
            Daily Visitors & Page Views (Last 7 Days)
          </div>
          <div className="h-48">
            {analytics.dailyPoints.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.dailyPoints}
                  margin={{ top: 6, right: 12, bottom: 0, left: -12 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    tickFormatter={(v: string) => v.slice(5)}
                  />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '11px',
                      color: '#f8fafc',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="pageViews"
                    name="Page Views"
                    stroke="#94a3b8"
                    fill="#e2e8f0"
                    fillOpacity={0.5}
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="visitors"
                    name="Visitors"
                    stroke="#0f172a"
                    fill="#0f172a"
                    fillOpacity={0.12}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No daily points returned yet
              </div>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Top Visitor Countries (7d)</span>
            <span className="text-[11px] text-slate-500">
              2xx: {formatCount(analytics.status2xx7d)} • 3xx: {formatCount(analytics.status3xx7d)}
            </span>
          </div>

          {analytics.topCountries.length > 0 ? (
            <div className="space-y-2">
              {analytics.topCountries.map((c) => {
                const pct =
                  totalCountryRequests > 0
                    ? Math.round((c.requests / totalCountryRequests) * 100)
                    : 0;
                return (
                  <div key={c.country} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-700">{c.country}</span>
                      <span className="text-slate-600 tabular-nums">
                        {formatCount(c.requests)} req ({pct}%) • {formatBytes(c.bytes)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-900"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-36 flex items-center justify-center text-xs text-slate-400">
              No country breakdown available yet
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
