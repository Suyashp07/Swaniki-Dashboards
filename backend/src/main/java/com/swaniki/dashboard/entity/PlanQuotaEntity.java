package com.swaniki.dashboard.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "plan_quotas")
public class PlanQuotaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String provider;

    @Column(nullable = false)
    private String accountLabel;

    @Column(nullable = false)
    private String planName;

    private boolean telemetryConnected;
    private int resetDayOfMonth;
    private Double ramUsedMb;
    private Double ramLimitMb;
    private Double diskUsedGb;
    private Double diskLimitGb;
    private Double bandwidthUsedGb;
    private Double bandwidthLimitGb;
    private Integer buildMinutesUsed;
    private Integer buildMinutesLimit;
    private Double monthlyCostUsd;
    private Double monthlyBudgetUsd;

    public Long getId() { return id; }
    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public String getAccountLabel() { return accountLabel; }
    public void setAccountLabel(String accountLabel) { this.accountLabel = accountLabel; }
    public String getPlanName() { return planName; }
    public void setPlanName(String planName) { this.planName = planName; }
    public boolean isTelemetryConnected() { return telemetryConnected; }
    public void setTelemetryConnected(boolean telemetryConnected) { this.telemetryConnected = telemetryConnected; }
    public int getResetDayOfMonth() { return resetDayOfMonth; }
    public void setResetDayOfMonth(int resetDayOfMonth) { this.resetDayOfMonth = resetDayOfMonth; }
    public Double getRamUsedMb() { return ramUsedMb; }
    public void setRamUsedMb(Double ramUsedMb) { this.ramUsedMb = ramUsedMb; }
    public Double getRamLimitMb() { return ramLimitMb; }
    public void setRamLimitMb(Double ramLimitMb) { this.ramLimitMb = ramLimitMb; }
    public Double getDiskUsedGb() { return diskUsedGb; }
    public void setDiskUsedGb(Double diskUsedGb) { this.diskUsedGb = diskUsedGb; }
    public Double getDiskLimitGb() { return diskLimitGb; }
    public void setDiskLimitGb(Double diskLimitGb) { this.diskLimitGb = diskLimitGb; }
    public Double getBandwidthUsedGb() { return bandwidthUsedGb; }
    public void setBandwidthUsedGb(Double bandwidthUsedGb) { this.bandwidthUsedGb = bandwidthUsedGb; }
    public Double getBandwidthLimitGb() { return bandwidthLimitGb; }
    public void setBandwidthLimitGb(Double bandwidthLimitGb) { this.bandwidthLimitGb = bandwidthLimitGb; }
    public Integer getBuildMinutesUsed() { return buildMinutesUsed; }
    public void setBuildMinutesUsed(Integer buildMinutesUsed) { this.buildMinutesUsed = buildMinutesUsed; }
    public Integer getBuildMinutesLimit() { return buildMinutesLimit; }
    public void setBuildMinutesLimit(Integer buildMinutesLimit) { this.buildMinutesLimit = buildMinutesLimit; }
    public Double getMonthlyCostUsd() { return monthlyCostUsd; }
    public void setMonthlyCostUsd(Double monthlyCostUsd) { this.monthlyCostUsd = monthlyCostUsd; }
    public Double getMonthlyBudgetUsd() { return monthlyBudgetUsd; }
    public void setMonthlyBudgetUsd(Double monthlyBudgetUsd) { this.monthlyBudgetUsd = monthlyBudgetUsd; }
}
