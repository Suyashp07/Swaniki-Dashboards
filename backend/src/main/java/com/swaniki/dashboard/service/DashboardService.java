package com.swaniki.dashboard.service;

import com.swaniki.dashboard.dto.*;
import com.swaniki.dashboard.entity.PlanQuotaEntity;
import com.swaniki.dashboard.entity.ProjectEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
import com.swaniki.dashboard.repository.ProjectRepository;
import com.swaniki.dashboard.repository.ServiceResourceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class DashboardService {

    private final ProjectRepository projectRepository;
    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;

    public DashboardService(
            ProjectRepository projectRepository,
            ServiceResourceRepository serviceResourceRepository,
            PlanQuotaRepository planQuotaRepository
    ) {
        this.projectRepository = projectRepository;
        this.serviceResourceRepository = serviceResourceRepository;
        this.planQuotaRepository = planQuotaRepository;
    }

    @Transactional(readOnly = true)
    public OverviewResponse getOverview() {
        List<ProjectEntity> projects = projectRepository.findAll();
        List<PlanQuotaEntity> quotas = planQuotaRepository.findAll();

        int totalServices = 0;
        int healthyServices = 0;
        int warningServices = 0;
        double totalRamUsed = 0;
        double totalRamLimit = 0;
        double totalDiskUsed = 0;
        double totalDiskLimit = 0;
        List<String> alerts = new ArrayList<>();

        for (ProjectEntity p : projects) {
            for (ServiceResourceEntity s : p.getServices()) {
                totalServices++;
                if ("HEALTHY".equalsIgnoreCase(s.getStatus())) {
                    healthyServices++;
                } else {
                    warningServices++;
                }
                totalRamUsed += s.getRamUsedMb();
                totalRamLimit += s.getRamLimitMb();
                totalDiskUsed += s.getDiskUsedGb();
                totalDiskLimit += s.getDiskLimitGb();

                if (s.getRamLimitMb() > 0 && (s.getRamUsedMb() / s.getRamLimitMb()) >= 0.80) {
                    alerts.add(String.format("%s (%s) RAM is at %.0f%% (%.0f / %.0f MB)",
                            s.getName(), s.getProvider(),
                            (s.getRamUsedMb() / s.getRamLimitMb()) * 100,
                            s.getRamUsedMb(), s.getRamLimitMb()));
                }
                if (s.getDiskLimitGb() > 0 && (s.getDiskUsedGb() / s.getDiskLimitGb()) >= 0.75) {
                    alerts.add(String.format("%s (%s) Disk space is at %.0f%% (%.1f / %.1f GB)",
                            s.getName(), s.getProvider(),
                            (s.getDiskUsedGb() / s.getDiskLimitGb()) * 100,
                            s.getDiskUsedGb(), s.getDiskLimitGb()));
                }
            }
        }

        double totalMonthlyCost = quotas.stream().mapToDouble(PlanQuotaEntity::getMonthlyCostUsd).sum();
        double totalMonthlyBudget = quotas.stream().mapToDouble(PlanQuotaEntity::getMonthlyBudgetUsd).sum();

        return new OverviewResponse(
                projects.size(),
                totalServices,
                healthyServices,
                warningServices,
                totalRamUsed,
                totalRamLimit,
                totalDiskUsed,
                totalDiskLimit,
                totalMonthlyCost,
                totalMonthlyBudget,
                alerts,
                projects.stream().map(this::toProjectDto).toList(),
                quotas.stream().map(this::toPlanQuotaDto).toList()
        );
    }

    @Transactional
    public int ingestAgentMetrics(AgentIngestRequest request) {
        List<ServiceResourceEntity> matching = serviceResourceRepository
                .findByHostLocationContainingIgnoreCase(request.hostId());

        for (ServiceResourceEntity service : matching) {
            service.setRamUsedMb(request.ramUsedMb());
            if (request.ramTotalMb() > 0) {
                service.setRamLimitMb(request.ramTotalMb());
            }
            service.setDiskUsedGb(request.diskUsedGb());
            if (request.diskTotalGb() > 0) {
                service.setDiskLimitGb(request.diskTotalGb());
            }
            service.setCpuPercent(request.cpuPercent());
            service.setLastSyncedAt(Instant.now());

            double ramPct = service.getRamLimitMb() > 0 ? service.getRamUsedMb() / service.getRamLimitMb() : 0;
            double diskPct = service.getDiskLimitGb() > 0 ? service.getDiskUsedGb() / service.getDiskLimitGb() : 0;
            service.setStatus((ramPct >= 0.80 || diskPct >= 0.80) ? "WARNING" : "HEALTHY");
        }
        serviceResourceRepository.saveAll(matching);
        return matching.size();
    }

    private ProjectDto toProjectDto(ProjectEntity p) {
        return new ProjectDto(
                p.getId(),
                p.getSlug(),
                p.getName(),
                p.getDescription(),
                p.getEnvironment(),
                p.getStatus(),
                p.getServices().stream().map(this::toServiceDto).toList()
        );
    }

    private ServiceResourceDto toServiceDto(ServiceResourceEntity s) {
        return new ServiceResourceDto(
                s.getId(),
                s.getName(),
                s.getRole(),
                s.getProvider(),
                s.getHostLocation(),
                s.getPlanName(),
                s.getStatus(),
                s.getRamUsedMb(),
                s.getRamLimitMb(),
                s.getDiskUsedGb(),
                s.getDiskLimitGb(),
                s.getCpuPercent(),
                s.getBandwidthUsedGb(),
                s.getBandwidthLimitGb(),
                s.getMonthlySpendUsd(),
                s.getMonthlyBudgetUsd(),
                s.getLastSyncedAt()
        );
    }

    private PlanQuotaDto toPlanQuotaDto(PlanQuotaEntity q) {
        return new PlanQuotaDto(
                q.getId(),
                q.getProvider(),
                q.getAccountLabel(),
                q.getPlanName(),
                q.getResetDayOfMonth(),
                q.getRamUsedMb(),
                q.getRamLimitMb(),
                q.getDiskUsedGb(),
                q.getDiskLimitGb(),
                q.getBandwidthUsedGb(),
                q.getBandwidthLimitGb(),
                q.getBuildMinutesUsed(),
                q.getBuildMinutesLimit(),
                q.getMonthlyCostUsd(),
                q.getMonthlyBudgetUsd()
        );
    }
}
