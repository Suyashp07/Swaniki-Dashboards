package com.swaniki.dashboard.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.List;

public record AgentIngestRequest(
        @NotBlank String hostId,
        double ramUsedMb,
        double ramTotalMb,
        double diskUsedGb,
        double diskTotalGb,
        double cpuPercent,
        List<AgentLogEntry> logs
) {
    public record AgentLogEntry(
            String source,
            String level,
            String message,
            String timestamp
    ) {}
}
