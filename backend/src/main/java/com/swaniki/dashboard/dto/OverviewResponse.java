package com.swaniki.dashboard.dto;

import java.util.List;

public record OverviewResponse(
        int totalProjects,
        int totalServices,
        int healthyServices,
        int warningServices,
        Double totalRamUsedMb,
        Double totalRamLimitMb,
        Double totalDiskUsedGb,
        Double totalDiskLimitGb,
        Double totalMonthlyCostUsd,
        Double totalMonthlyBudgetUsd,
        List<String> alerts,
        List<ProjectDto> projects,
        List<PlanQuotaDto> planQuotas
) {}
