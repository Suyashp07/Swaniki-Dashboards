package com.swaniki.dashboard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "domain_analytics", uniqueConstraints = {
        @UniqueConstraint(name = "uk_domain_analytics_project_domain", columnNames = {"projectId", "domain"})
})
public class DomainAnalyticsEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long projectId;

    @Column(nullable = false)
    private String domain;

    private String zoneId;
    private String planName;
    private String zoneStatus;
    private String sslMode;

    private long visitorsToday;
    private long visitors7d;
    private long pageViewsToday;
    private long pageViews7d;
    private long requestsToday;
    private long requests7d;
    private long cachedRequests7d;
    private long bandwidthBytes7d;
    private long cachedBytes7d;
    private long threats7d;
    private long status2xx7d;
    private long status3xx7d;
    private long status4xx7d;
    private long status5xx7d;

    @Column(length = 4000)
    private String dailyPointsJson;

    @Column(length = 2000)
    private String topCountriesJson;

    private Instant lastSyncedAt;

    public Long getId() { return id; }
    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }
    public String getDomain() { return domain; }
    public void setDomain(String domain) { this.domain = domain; }
    public String getZoneId() { return zoneId; }
    public void setZoneId(String zoneId) { this.zoneId = zoneId; }
    public String getPlanName() { return planName; }
    public void setPlanName(String planName) { this.planName = planName; }
    public String getZoneStatus() { return zoneStatus; }
    public void setZoneStatus(String zoneStatus) { this.zoneStatus = zoneStatus; }
    public String getSslMode() { return sslMode; }
    public void setSslMode(String sslMode) { this.sslMode = sslMode; }
    public long getVisitorsToday() { return visitorsToday; }
    public void setVisitorsToday(long visitorsToday) { this.visitorsToday = visitorsToday; }
    public long getVisitors7d() { return visitors7d; }
    public void setVisitors7d(long visitors7d) { this.visitors7d = visitors7d; }
    public long getPageViewsToday() { return pageViewsToday; }
    public void setPageViewsToday(long pageViewsToday) { this.pageViewsToday = pageViewsToday; }
    public long getPageViews7d() { return pageViews7d; }
    public void setPageViews7d(long pageViews7d) { this.pageViews7d = pageViews7d; }
    public long getRequestsToday() { return requestsToday; }
    public void setRequestsToday(long requestsToday) { this.requestsToday = requestsToday; }
    public long getRequests7d() { return requests7d; }
    public void setRequests7d(long requests7d) { this.requests7d = requests7d; }
    public long getCachedRequests7d() { return cachedRequests7d; }
    public void setCachedRequests7d(long cachedRequests7d) { this.cachedRequests7d = cachedRequests7d; }
    public long getBandwidthBytes7d() { return bandwidthBytes7d; }
    public void setBandwidthBytes7d(long bandwidthBytes7d) { this.bandwidthBytes7d = bandwidthBytes7d; }
    public long getCachedBytes7d() { return cachedBytes7d; }
    public void setCachedBytes7d(long cachedBytes7d) { this.cachedBytes7d = cachedBytes7d; }
    public long getThreats7d() { return threats7d; }
    public void setThreats7d(long threats7d) { this.threats7d = threats7d; }
    public long getStatus2xx7d() { return status2xx7d; }
    public void setStatus2xx7d(long status2xx7d) { this.status2xx7d = status2xx7d; }
    public long getStatus3xx7d() { return status3xx7d; }
    public void setStatus3xx7d(long status3xx7d) { this.status3xx7d = status3xx7d; }
    public long getStatus4xx7d() { return status4xx7d; }
    public void setStatus4xx7d(long status4xx7d) { this.status4xx7d = status4xx7d; }
    public long getStatus5xx7d() { return status5xx7d; }
    public void setStatus5xx7d(long status5xx7d) { this.status5xx7d = status5xx7d; }
    public String getDailyPointsJson() { return dailyPointsJson; }
    public void setDailyPointsJson(String dailyPointsJson) { this.dailyPointsJson = dailyPointsJson; }
    public String getTopCountriesJson() { return topCountriesJson; }
    public void setTopCountriesJson(String topCountriesJson) { this.topCountriesJson = topCountriesJson; }
    public Instant getLastSyncedAt() { return lastSyncedAt; }
    public void setLastSyncedAt(Instant lastSyncedAt) { this.lastSyncedAt = lastSyncedAt; }
}
