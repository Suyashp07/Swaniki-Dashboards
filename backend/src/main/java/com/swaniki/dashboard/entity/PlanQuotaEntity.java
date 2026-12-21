package com.swaniki.dashboard.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "plan_quotas")
public class PlanQuotaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String provider; // AWS, Render, Vercel

    @Column(nullable = false)
    private String accountLabel;

    @Column(nullable = false)
    private String planName;

    private int resetDayOfMonth;
    private double ramUsedMb;
    private double ramLimitMb;
    private double diskUsedGb;
    private double diskLimitGb;
    private double bandwidthUsedGb;
    private double bandwidthLimitGb;
    private int buildMinutesUsed;
    private int buildMinutesLimit;
    private double monthlyCostUsd;
    private double monthlyBudgetUsd;

    public Long getId() { return id; }
    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public String getAccountLabel() { return accountLabel; }
    public void setAccountLabel(String accountLabel) { this.accountLabel = accountLabel; }
    public String getPlanName() { return planName; }
    public void setPlanName(String planName) { this.planName = planName; }
    public int getResetDayOfMonth() { return resetDayOfMonth; }
    public void setResetDayOfMonth(int resetDayOfMonth) { this.resetDayOfMonth = resetDayOfMonth; }
    public double getRamUsedMb() { return ramUsedMb; }
    public void setRamUsedMb(double ramUsedMb) { this.ramUsedMb = ramUsedMb; }
    public double getRamLimitMb() { return ramLimitMb; }
    public void setRamLimitMb(double ramLimitMb) { this.ramLimitMb = ramLimitMb; }
    public double getDiskUsedGb() { return diskUsedGb; }
    public void setDiskUsedGb(double diskUsedGb) { this.diskUsedGb = diskUsedGb; }
    public double getDiskLimitGb() { return diskLimitGb; }
    public void setDiskLimitGb(double diskLimitGb) { this.diskLimitGb = diskLimitGb; }
    public double getBandwidthUsedGb() { return bandwidthUsedGb; }
    public void setBandwidthUsedGb(double bandwidthUsedGb) { this.bandwidthUsedGb = bandwidthUsedGb; }
    public double getBandwidthLimitGb() { return bandwidthLimitGb; }
    public void setBandwidthLimitGb(double bandwidthLimitGb) { this.bandwidthLimitGb = bandwidthLimitGb; }
    public int getBuildMinutesUsed() { return buildMinutesUsed; }
    public void setBuildMinutesUsed(int buildMinutesUsed) { this.buildMinutesUsed = buildMinutesUsed; }
    public int getBuildMinutesLimit() { return buildMinutesLimit; }
    public void setBuildMinutesLimit(int buildMinutesLimit) { this.buildMinutesLimit = buildMinutesLimit; }
    public double getMonthlyCostUsd() { return monthlyCostUsd; }
    public void setMonthlyCostUsd(double monthlyCostUsd) { this.monthlyCostUsd = monthlyCostUsd; }
    public double getMonthlyBudgetUsd() { return monthlyBudgetUsd; }
    public void setMonthlyBudgetUsd(double monthlyBudgetUsd) { this.monthlyBudgetUsd = monthlyBudgetUsd; }
}
