package com.swaniki.dashboard.dto;

import java.time.Instant;

public record ServiceLogDto(
        Long id,
        Long projectId,
        Long serviceId,
        String serviceName,
        String provider,
        String source,
        String level,
        Integer httpStatus,
        Long latencyMs,
        String message,
        Instant createdAt
) {}
