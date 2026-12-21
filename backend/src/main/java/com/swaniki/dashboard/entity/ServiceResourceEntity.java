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
    private String role; // Frontend, Backend, Database, Bridge

    @Column(nullable = false)
    private String provider; // AWS, Render, Vercel

    @Column(nullable = false)
    private String hostLocation;

    @Column(nullable = false)
    private String planName;

    @Column(nullable = false)
    private String status; // HEALTHY, WARNING, CRITICAL

    private double ramUsedMb;
    private double ramLimitMb;
    private double diskUsedGb;
    private double diskLimitGb;
    private double cpuPercent;
    private double bandwidthUsedGb;
    private double bandwidthLimitGb;
    private double monthlySpendUsd;
    private double monthlyBudgetUsd;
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
    public String getPlanName() { return planName; }
    public void setPlanName(String planName) { this.planName = planName; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public double getRamUsedMb() { return ramUsedMb; }
    public void setRamUsedMb(double ramUsedMb) { this.ramUsedMb = ramUsedMb; }
    public double getRamLimitMb() { return ramLimitMb; }
    public void setRamLimitMb(double ramLimitMb) { this.ramLimitMb = ramLimitMb; }
    public double getDiskUsedGb() { return diskUsedGb; }
    public void setDiskUsedGb(double diskUsedGb) { this.diskUsedGb = diskUsedGb; }
    public double getDiskLimitGb() { return diskLimitGb; }
    public void setDiskLimitGb(double diskLimitGb) { this.diskLimitGb = diskLimitGb; }
    public double getCpuPercent() { return cpuPercent; }
    public void setCpuPercent(double cpuPercent) { this.cpuPercent = cpuPercent; }
    public double getBandwidthUsedGb() { return bandwidthUsedGb; }
    public void setBandwidthUsedGb(double bandwidthUsedGb) { this.bandwidthUsedGb = bandwidthUsedGb; }
    public double getBandwidthLimitGb() { return bandwidthLimitGb; }
    public void setBandwidthLimitGb(double bandwidthLimitGb) { this.bandwidthLimitGb = bandwidthLimitGb; }
    public double getMonthlySpendUsd() { return monthlySpendUsd; }
    public void setMonthlySpendUsd(double monthlySpendUsd) { this.monthlySpendUsd = monthlySpendUsd; }
    public double getMonthlyBudgetUsd() { return monthlyBudgetUsd; }
    public void setMonthlyBudgetUsd(double monthlyBudgetUsd) { this.monthlyBudgetUsd = monthlyBudgetUsd; }
    public Instant getLastSyncedAt() { return lastSyncedAt; }
    public void setLastSyncedAt(Instant lastSyncedAt) { this.lastSyncedAt = lastSyncedAt; }
}
