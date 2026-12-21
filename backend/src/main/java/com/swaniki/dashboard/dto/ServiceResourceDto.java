package com.swaniki.dashboard.dto;

import java.time.Instant;

public record ServiceResourceDto(
        Long id,
        String name,
        String role,
        String provider,
        String hostOrRegion,
        String planName,
        String status,
        double ramUsedMb,
        double ramLimitMb,
        double diskUsedGb,
        double diskLimitGb,
        double cpuPercent,
        double bandwidthUsedGb,
        double bandwidthLimitGb,
        double monthlySpendUsd,
        double monthlyBudgetUsd,
        Instant lastSyncedAt
) {}
