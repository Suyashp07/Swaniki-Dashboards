package com.swaniki.dashboard.dto;

import java.util.List;

public record ProjectDto(
        Long id,
        String slug,
        String name,
        String description,
        String environment,
        String status,
        List<ServiceResourceDto> services,
        List<DomainAnalyticsDto> domainAnalytics
) {}
