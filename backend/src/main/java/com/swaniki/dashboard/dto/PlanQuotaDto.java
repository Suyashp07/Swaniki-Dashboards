package com.swaniki.dashboard.dto;

public record PlanQuotaDto(
        Long id,
        String provider,
        String accountLabel,
        String planName,
        int resetDayOfMonth,
        double ramUsedMb,
        double ramLimitMb,
        double diskUsedGb,
        double diskLimitGb,
        double bandwidthUsedGb,
        double bandwidthLimitGb,
        int buildMinutesUsed,
        int buildMinutesLimit,
        double monthlyCostUsd,
        double monthlyBudgetUsd
) {}
