package com.swaniki.dashboard.dto;

public record PlanQuotaDto(
        Long id,
        String provider,
        String accountLabel,
        String planName,
        boolean telemetryConnected,
        int resetDayOfMonth,
        Double ramUsedMb,
        Double ramLimitMb,
        Double diskUsedGb,
        Double diskLimitGb,
        Double bandwidthUsedGb,
        Double bandwidthLimitGb,
        Integer buildMinutesUsed,
        Integer buildMinutesLimit,
        Double monthlyCostUsd,
        Double monthlyBudgetUsd
) {}
