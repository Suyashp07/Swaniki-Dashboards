package com.swaniki.dashboard.dto;

import java.time.Instant;
import java.util.List;

public record DomainAnalyticsDto(
        String domain,
        String zoneId,
        String planName,
        String zoneStatus,
        String sslMode,
        long visitorsToday,
        long visitors7d,
        long pageViewsToday,
        long pageViews7d,
        long requestsToday,
        long requests7d,
        long cachedRequests7d,
        double cacheHitRatePercent,
        long bandwidthBytes7d,
        long cachedBytes7d,
        long threats7d,
        long status2xx7d,
        long status3xx7d,
        long status4xx7d,
        long status5xx7d,
        List<DailyPoint> dailyPoints,
        List<CountryTraffic> topCountries,
        Instant lastSyncedAt
) {
    public record DailyPoint(
            String date,
            long visitors,
            long pageViews,
            long requests,
            long cachedRequests,
            long bytes,
            long threats
    ) {}

    public record CountryTraffic(
            String country,
            long requests,
            long bytes,
            long threats
    ) {}
}
