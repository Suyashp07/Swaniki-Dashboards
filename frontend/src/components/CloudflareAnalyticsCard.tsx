import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DomainAnalytics, DomainCountryTraffic } from '../types/dashboard';

interface CloudflareAnalyticsCardProps {
  analytics: DomainAnalytics;
}

type RangePreset = 'today' | 'yesterday' | '7d' | '14d' | '30d' | 'custom';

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
  const sortedPoints = useMemo(
    () => [...(analytics.dailyPoints ?? [])].sort((a, b) => a.date.localeCompare(b.date)),
    [analytics.dailyPoints]
  );

  const minDate = sortedPoints[0]?.date ?? '';
  const maxDate = sortedPoints[sortedPoints.length - 1]?.date ?? '';

  const [preset, setPreset] = useState<RangePreset>('7d');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const applyPreset = (next: RangePreset) => {
    setPreset(next);
    if (sortedPoints.length === 0) return;
    if (next === 'today') {
      setFromDate(maxDate);
      setToDate(maxDate);
    } else if (next === 'yesterday') {
      const y = sortedPoints.length >= 2 ? sortedPoints[sortedPoints.length - 2].date : maxDate;
      setFromDate(y);
      setToDate(y);
    } else if (next === '7d') {
      const start = sortedPoints[Math.max(0, sortedPoints.length - 7)].date;
      setFromDate(start);
      setToDate(maxDate);
    } else if (next === '14d') {
      const start = sortedPoints[Math.max(0, sortedPoints.length - 14)].date;
      setFromDate(start);
      setToDate(maxDate);
    } else if (next === '30d') {
      setFromDate(minDate);
      setToDate(maxDate);
    }
  };

  const effectiveFrom = useMemo(() => {
    if (fromDate) return fromDate;
    if (sortedPoints.length === 0) return '';
    return sortedPoints[Math.max(0, sortedPoints.length - 7)].date;
  }, [fromDate, sortedPoints]);

  const effectiveTo = toDate || maxDate;

  const filteredPoints = useMemo(() => {
    if (sortedPoints.length === 0) return [];
    return sortedPoints.filter((p) => {
      if (effectiveFrom && p.date < effectiveFrom) return false;
      if (effectiveTo && p.date > effectiveTo) return false;
      return true;
    });
  }, [sortedPoints, effectiveFrom, effectiveTo]);

  const aggregated = useMemo(() => {
    const isSingleFullDefault =
      preset === '7d' && !fromDate && !toDate && filteredPoints.length > 0;

    let visitors = 0;
    let pageViews = 0;
    let requests = 0;
    let cachedRequests = 0;
    let bytes = 0;
    let cachedBytes = 0;
    let threats = 0;
    let s2xx = 0;
    let s3xx = 0;
    let s4xx = 0;
    let s5xx = 0;
    let hasPerDayStatuses = false;
    let hasPerDayCachedBytes = false;
    const countryMap = new Map<string, DomainCountryTraffic>();

    for (const p of filteredPoints) {
      visitors += p.visitors;
      pageViews += p.pageViews;
      requests += p.requests;
      cachedRequests += p.cachedRequests;
      bytes += p.bytes;
      threats += p.threats;
      if (p.cachedBytes !== undefined) {
        hasPerDayCachedBytes = true;
        cachedBytes += p.cachedBytes;
      }
      if (p.status2xx !== undefined || p.status4xx !== undefined || p.status5xx !== undefined) {
        hasPerDayStatuses = true;
        s2xx += p.status2xx ?? 0;
        s3xx += p.status3xx ?? 0;
        s4xx += p.status4xx ?? 0;
        s5xx += p.status5xx ?? 0;
      }
      if (p.countries) {
        for (const c of p.countries) {
          const acc = countryMap.get(c.country) || {
            country: c.country,
            requests: 0,
            bytes: 0,
            threats: 0,
          };
          acc.requests += c.requests;
          acc.bytes += c.bytes;
          acc.threats += c.threats;
          countryMap.set(c.country, acc);
        }
      }
    }

    const cacheHitPct = requests > 0 ? Math.round((cachedRequests * 1000) / requests) / 10 : 0;

    const countries =
      countryMap.size > 0
        ? Array.from(countryMap.values())
            .sort((a, b) => b.requests - a.requests)
            .slice(0, 8)
        : isSingleFullDefault
          ? analytics.topCountries
          : [];

    return {
      visitors: filteredPoints.length > 0 ? visitors : analytics.visitors7d,
      pageViews: filteredPoints.length > 0 ? pageViews : analytics.pageViews7d,
      requests: filteredPoints.length > 0 ? requests : analytics.requests7d,
      cachedRequests: filteredPoints.length > 0 ? cachedRequests : analytics.cachedRequests7d,
      cacheHitPct: filteredPoints.length > 0 ? cacheHitPct : analytics.cacheHitRatePercent,
      bytes: filteredPoints.length > 0 ? bytes : analytics.bandwidthBytes7d,
      cachedBytes: hasPerDayCachedBytes ? cachedBytes : isSingleFullDefault ? analytics.cachedBytes7d : 0,
      threats: filteredPoints.length > 0 ? threats : analytics.threats7d,
      s2xx: hasPerDayStatuses ? s2xx : analytics.status2xx7d,
      s3xx: hasPerDayStatuses ? s3xx : analytics.status3xx7d,
      s4xx: hasPerDayStatuses ? s4xx : analytics.status4xx7d,
      s5xx: hasPerDayStatuses ? s5xx : analytics.status5xx7d,
      hasPerDayStatuses,
      hasPerDayCachedBytes,
      countries,
    };
  }, [filteredPoints, preset, fromDate, toDate, analytics]);

  const totalCountryRequests = aggregated.countries.reduce((sum, c) => sum + c.requests, 0);
  const rangeLabel =
    effectiveFrom && effectiveTo
      ? effectiveFrom === effectiveTo
        ? effectiveFrom
        : `${effectiveFrom} → ${effectiveTo}`
      : 'Last 7 Days';

  const presetButtons: { id: RangePreset; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: '7d', label: '7d' },
    { id: '14d', label: '14d' },
    { id: '30d', label: '30d' },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Cloudflare Edge & Visitor Analytics — {analytics.domain}
          </h3>
          <p className="text-xs text-slate-500">
            Zone-wide totals for all {analytics.domain} subdomains (includes automated traffic & health checks)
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

      {/* Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {presetButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => applyPreset(btn.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer transition ${
                preset === btn.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
          <label className="flex items-center gap-1.5">
            <span>From</span>
            <input
              type="date"
              value={effectiveFrom}
              min={minDate}
              max={effectiveTo || maxDate}
              onChange={(e) => {
                setPreset('custom');
                setFromDate(e.target.value);
              }}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>To</span>
            <input
              type="date"
              value={effectiveTo}
              min={effectiveFrom || minDate}
              max={maxDate}
              onChange={(e) => {
                setPreset('custom');
                setToDate(e.target.value);
              }}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800"
            />
          </label>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Unique Visitors</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatCount(aggregated.visitors)}
          </span>
          <span className="text-[11px] text-slate-500">{filteredPoints.length || 0} day(s)</span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Page Views</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatCount(aggregated.pageViews)}
          </span>
          <span className="text-[11px] text-slate-500">
            Today: {formatCount(analytics.pageViewsToday)}
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Total Requests</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatCount(aggregated.requests)}
          </span>
          <span className="text-[11px] text-slate-500">
            Today: {formatCount(analytics.requestsToday)}
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Cache Hit Ratio</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {aggregated.cacheHitPct.toFixed(1)}%
          </span>
          <span className="text-[11px] text-slate-500">
            {formatCount(aggregated.cachedRequests)} cached
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Bandwidth</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatBytes(aggregated.bytes)}
          </span>
          <span className="text-[11px] text-slate-500">
            {aggregated.hasPerDayCachedBytes || preset === '7d'
              ? `Saved: ${formatBytes(aggregated.cachedBytes)}`
              : rangeLabel}
          </span>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <span className="block text-[11px] text-slate-500">Threats & 5xx</span>
          <span className="mt-0.5 block text-lg font-semibold text-slate-900 tabular-nums">
            {formatCount(aggregated.threats)}
          </span>
          <span className="text-[11px] text-slate-500">
            4xx: {formatCount(aggregated.s4xx)} • 5xx: {formatCount(aggregated.s5xx)}
          </span>
        </div>
      </div>

      {/* Charts & Breakdown */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700">Daily Visitors & Page Views</span>
            <span className="text-[11px] text-slate-500 tabular-nums">{rangeLabel}</span>
          </div>
          <div className="h-48">
            {filteredPoints.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={filteredPoints}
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
                No data for selected date range
              </div>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Top Visitor Countries</span>
            <span className="text-[11px] text-slate-500">
              2xx: {formatCount(aggregated.s2xx)} • 3xx: {formatCount(aggregated.s3xx)}
            </span>
          </div>

          {aggregated.countries.length > 0 ? (
            <div className="space-y-2">
              {aggregated.countries.map((c) => {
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
              No country breakdown for selected date range
            </div>
          )}
        </div>
      </div>

      {/* Subdomain Breakdown (Last 24h) */}
      {(analytics.subdomains ?? []).length > 0 && (
        <div className="rounded-lg border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              Subdomain Breakdown (Last 24 Hours)
            </span>
            <span className="text-[11px] text-slate-500">
              {analytics.subdomains!.length} active proxied hostnames
            </span>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {(() => {
              const totalSub = analytics.subdomains!.reduce((s, x) => s + x.requests, 0);
              return analytics.subdomains!.map((sub) => {
                const pct = totalSub > 0 ? Math.round((sub.requests / totalSub) * 100) : 0;
                return (
                  <div key={sub.host} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-medium text-slate-800 truncate">
                        {sub.host}
                      </span>
                      <span className="text-slate-600 tabular-nums shrink-0">
                        {formatCount(sub.requests)} req ({pct}%)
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
              });
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
