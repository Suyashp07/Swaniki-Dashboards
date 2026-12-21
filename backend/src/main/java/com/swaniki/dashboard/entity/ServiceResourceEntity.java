package com.swaniki.dashboard.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "service_resources")
public class ServiceResourceEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id", nullable = false)
    private ProjectEntity project;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String role;

    @Column(nullable = false)
    private String provider;

    @Column(nullable = false)
    private String hostLocation;

    private String endpointUrl;

    @Column(nullable = false)
    private String planName;

    @Column(nullable = false)
    private String status; // HEALTHY, DEGRADED, DOWN, UNKNOWN

    @Column(nullable = false)
    private String telemetrySource; // LIVE_PROBE, EC2_AGENT, RENDER_API, VERCEL_API, UNCONNECTED

    private Long latencyMs;
    private Integer httpStatus;
    private String latencyHistory; // Comma-separated recent real probe latencies
    private String liveDetail; // Real parsed signal e.g. "PostgreSQL OK" or "Baileys: connected"

    private Double ramUsedMb;
    private Double ramLimitMb;
    private Double diskUsedGb;
    private Double diskLimitGb;
    private Double cpuPercent;
    private Double bandwidthUsedGb;
    private Double bandwidthLimitGb;
    private Double monthlySpendUsd;
    private Double monthlyBudgetUsd;
    private Instant lastSyncedAt;

    public Long getId() { return id; }
    public ProjectEntity getProject() { return project; }
    public void setProject(ProjectEntity project) { this.project = project; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public String getHostLocation() { return hostLocation; }
    public void setHostLocation(String hostLocation) { this.hostLocation = hostLocation; }
    public String getEndpointUrl() { return endpointUrl; }
    public void setEndpointUrl(String endpointUrl) { this.endpointUrl = endpointUrl; }
    public String getPlanName() { return planName; }
    public void setPlanName(String planName) { this.planName = planName; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getTelemetrySource() { return telemetrySource; }
    public void setTelemetrySource(String telemetrySource) { this.telemetrySource = telemetrySource; }
    public Long getLatencyMs() { return latencyMs; }
    public void setLatencyMs(Long latencyMs) { this.latencyMs = latencyMs; }
    public Integer getHttpStatus() { return httpStatus; }
    public void setHttpStatus(Integer httpStatus) { this.httpStatus = httpStatus; }
    public String getLatencyHistory() { return latencyHistory; }
    public void setLatencyHistory(String latencyHistory) { this.latencyHistory = latencyHistory; }
    public String getLiveDetail() { return liveDetail; }
    public void setLiveDetail(String liveDetail) { this.liveDetail = liveDetail; }
    public Double getRamUsedMb() { return ramUsedMb; }
    public void setRamUsedMb(Double ramUsedMb) { this.ramUsedMb = ramUsedMb; }
    public Double getRamLimitMb() { return ramLimitMb; }
    public void setRamLimitMb(Double ramLimitMb) { this.ramLimitMb = ramLimitMb; }
    public Double getDiskUsedGb() { return diskUsedGb; }
    public void setDiskUsedGb(Double diskUsedGb) { this.diskUsedGb = diskUsedGb; }
    public Double getDiskLimitGb() { return diskLimitGb; }
    public void setDiskLimitGb(Double diskLimitGb) { this.diskLimitGb = diskLimitGb; }
    public Double getCpuPercent() { return cpuPercent; }
    public void setCpuPercent(Double cpuPercent) { this.cpuPercent = cpuPercent; }
    public Double getBandwidthUsedGb() { return bandwidthUsedGb; }
    public void setBandwidthUsedGb(Double bandwidthUsedGb) { this.bandwidthUsedGb = bandwidthUsedGb; }
    public Double getBandwidthLimitGb() { return bandwidthLimitGb; }
    public void setBandwidthLimitGb(Double bandwidthLimitGb) { this.bandwidthLimitGb = bandwidthLimitGb; }
    public Double getMonthlySpendUsd() { return monthlySpendUsd; }
    public void setMonthlySpendUsd(Double monthlySpendUsd) { this.monthlySpendUsd = monthlySpendUsd; }
    public Double getMonthlyBudgetUsd() { return monthlyBudgetUsd; }
    public void setMonthlyBudgetUsd(Double monthlyBudgetUsd) { this.monthlyBudgetUsd = monthlyBudgetUsd; }
    public Instant getLastSyncedAt() { return lastSyncedAt; }
    public void setLastSyncedAt(Instant lastSyncedAt) { this.lastSyncedAt = lastSyncedAt; }
}
