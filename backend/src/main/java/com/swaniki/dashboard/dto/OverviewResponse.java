package com.swaniki.dashboard.dto;

import java.util.List;

public record OverviewResponse(
        int totalProjects,
        int totalServices,
        int healthyServices,
        int warningServices,
        double totalRamUsedMb,
        double totalRamLimitMb,
        double totalDiskUsedGb,
        double totalDiskLimitGb,
        double totalMonthlyCostUsd,
        double totalMonthlyBudgetUsd,
        List<String> alerts,
        List<ProjectDto> projects,
        List<PlanQuotaDto> planQuotas
) {}
