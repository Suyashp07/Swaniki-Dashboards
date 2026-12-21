package com.swaniki.dashboard.dto;

import java.time.Instant;
import java.util.List;

public record ServiceResourceDto(
        Long id,
        String name,
        String role,
        String provider,
        String hostLocation,
        String endpointUrl,
        String planName,
        String status,
        String telemetrySource,
        Long latencyMs,
        Integer httpStatus,
        String liveDetail,
        List<Long> latencyHistory,
        Double ramUsedMb,
        Double ramLimitMb,
        Double diskUsedGb,
        Double diskLimitGb,
        Double cpuPercent,
        Double bandwidthUsedGb,
        Double bandwidthLimitGb,
        Double monthlySpendUsd,
        Double monthlyBudgetUsd,
        Instant lastSyncedAt
) {}
