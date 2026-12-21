package com.swaniki.dashboard.dto;

import jakarta.validation.constraints.NotBlank;

public record AgentIngestRequest(
        @NotBlank String hostId,
        double ramUsedMb,
        double ramTotalMb,
        double diskUsedGb,
        double diskTotalGb,
        double cpuPercent
) {}
