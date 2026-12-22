package com.swaniki.dashboard.service;

import com.swaniki.dashboard.dto.*;
import com.swaniki.dashboard.entity.PlanQuotaEntity;
import com.swaniki.dashboard.entity.ProjectEntity;
import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
import com.swaniki.dashboard.repository.ProjectRepository;
import com.swaniki.dashboard.repository.ServiceResourceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Service
public class DashboardService {

    private final ProjectRepository projectRepository;
    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final ServiceLogService serviceLogService;

    public DashboardService(
            ProjectRepository projectRepository,
            ServiceResourceRepository serviceResourceRepository,
            PlanQuotaRepository planQuotaRepository,
            ServiceLogService serviceLogService
    ) {
        this.projectRepository = projectRepository;
        this.serviceResourceRepository = serviceResourceRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.serviceLogService = serviceLogService;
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
        boolean hasRam = false;
        double totalDiskUsed = 0;
        double totalDiskLimit = 0;
        boolean hasDisk = false;
        List<String> alerts = new ArrayList<>();

        for (ProjectEntity p : projects) {
            for (ServiceResourceEntity s : p.getServices()) {
                totalServices++;
                if ("HEALTHY".equalsIgnoreCase(s.getStatus())) {
                    healthyServices++;
                } else if ("DEGRADED".equalsIgnoreCase(s.getStatus()) || "DOWN".equalsIgnoreCase(s.getStatus())) {
                    warningServices++;
                    alerts.add(String.format("%s (%s) is %s", s.getName(), s.getProvider(), s.getStatus()));
                }

                if (s.getRamUsedMb() != null && s.getRamLimitMb() != null && s.getRamLimitMb() > 0) {
                    hasRam = true;
                    totalRamUsed += s.getRamUsedMb();
                    totalRamLimit += s.getRamLimitMb();
                    if ((s.getRamUsedMb() / s.getRamLimitMb()) >= 0.80) {
                        alerts.add(String.format("%s (%s) RAM >= 80%%", s.getName(), s.getProvider()));
                    }
                }
                if (s.getDiskUsedGb() != null && s.getDiskLimitGb() != null && s.getDiskLimitGb() > 0) {
                    hasDisk = true;
                    totalDiskUsed += s.getDiskUsedGb();
                    totalDiskLimit += s.getDiskLimitGb();
                    if ((s.getDiskUsedGb() / s.getDiskLimitGb()) >= 0.80) {
                        alerts.add(String.format("%s (%s) Disk >= 80%%", s.getName(), s.getProvider()));
                    }
                }
            }
        }

        double totalCost = quotas.stream().filter(q -> q.getMonthlyCostUsd() != null).mapToDouble(PlanQuotaEntity::getMonthlyCostUsd).sum();
        double totalBudget = quotas.stream().filter(q -> q.getMonthlyBudgetUsd() != null).mapToDouble(PlanQuotaEntity::getMonthlyBudgetUsd).sum();
        boolean hasCost = quotas.stream().anyMatch(q -> q.getMonthlyCostUsd() != null);

        return new OverviewResponse(
                projects.size(),
                totalServices,
                healthyServices,
                warningServices,
                hasRam ? totalRamUsed : null,
                hasRam ? totalRamLimit : null,
                hasDisk ? totalDiskUsed : null,
                hasDisk ? totalDiskLimit : null,
                hasCost ? totalCost : null,
                totalBudget > 0 ? totalBudget : null,
                alerts,
                projects.stream().map(this::toProjectDto).toList(),
                quotas.stream().map(this::toPlanQuotaDto).toList()
        );
    }

    @Transactional
    public int ingestAgentMetrics(AgentIngestRequest request) {
        List<ServiceResourceEntity> matching = serviceResourceRepository
                .findByHostLocationContainingIgnoreCase(request.hostId());

        List<ServiceLogEntity> logs = new ArrayList<>();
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
            service.setTelemetrySource("EC2_AGENT");
            service.setLastSyncedAt(Instant.now());

            double ramPct = (service.getRamLimitMb() != null && service.getRamLimitMb() > 0)
                    ? service.getRamUsedMb() / service.getRamLimitMb() : 0;
            double diskPct = (service.getDiskLimitGb() != null && service.getDiskLimitGb() > 0)
                    ? service.getDiskUsedGb() / service.getDiskLimitGb() : 0;
            boolean degraded = ramPct >= 0.80 || diskPct >= 0.80;
            service.setStatus(degraded ? "DEGRADED" : "HEALTHY");

            if (service.getProject() != null) {
                logs.add(ServiceLogService.buildEntry(
                        service.getProject().getId(),
                        service.getId(),
                        service.getName(),
                        service.getProvider(),
                        "EC2_AGENT",
                        degraded ? "WARN" : "INFO",
                        null,
                        null,
                        String.format("EC2 agent (%s): RAM %.0f/%.0f MB, Disk %.1f/%.1f GB, CPU %.2f%%",
                                request.hostId(), request.ramUsedMb(), request.ramTotalMb(),
                                request.diskUsedGb(), request.diskTotalGb(), request.cpuPercent())
                ));
            }
        }
        serviceResourceRepository.saveAll(matching);
        serviceLogService.recordAll(logs);

        // Also update AWS PlanQuota with real EC2 agent data
        planQuotaRepository.findAll().stream()
                .filter(q -> "AWS".equalsIgnoreCase(q.getProvider()))
                .forEach(q -> {
                    q.setTelemetryConnected(true);
                    q.setRamUsedMb(request.ramUsedMb());
                    q.setRamLimitMb(request.ramTotalMb());
                    q.setDiskUsedGb(request.diskUsedGb());
                    q.setDiskLimitGb(request.diskTotalGb());
                    planQuotaRepository.save(q);
                });

        return matching.size();
    }

    private ProjectDto toProjectDto(ProjectEntity p) {
        List<ServiceResourceEntity> services = p.getServices();
        return new ProjectDto(
                p.getId(),
                p.getSlug(),
                p.getName(),
                p.getDescription(),
                p.getEnvironment(),
                computeProjectStatus(services),
                services.stream().map(this::toServiceDto).toList()
        );
    }

    private String computeProjectStatus(List<ServiceResourceEntity> services) {
        if (services == null || services.isEmpty()) {
            return "UNKNOWN";
        }
        long downCount = services.stream().filter(s -> "DOWN".equalsIgnoreCase(s.getStatus())).count();
        long degradedCount = services.stream().filter(s -> "DEGRADED".equalsIgnoreCase(s.getStatus())).count();
        long healthyCount = services.stream().filter(s -> "HEALTHY".equalsIgnoreCase(s.getStatus())).count();

        if (downCount == services.size()) return "DOWN";
        if (downCount > 0 || degradedCount > 0) return "DEGRADED";
        if (healthyCount > 0) return "HEALTHY";
        return "UNKNOWN";
    }

    private ServiceResourceDto toServiceDto(ServiceResourceEntity s) {
        List<Long> history = List.of();
        if (s.getLatencyHistory() != null && !s.getLatencyHistory().isBlank()) {
            history = Arrays.stream(s.getLatencyHistory().split(","))
                    .map(String::trim)
                    .filter(v -> !v.isEmpty())
                    .map(Long::parseLong)
                    .toList();
        }
        return new ServiceResourceDto(
                s.getId(),
                s.getName(),
                s.getRole(),
                s.getProvider(),
                s.getHostLocation(),
                s.getEndpointUrl(),
                s.getPlanName(),
                s.getStatus(),
                s.getTelemetrySource(),
                s.getLatencyMs(),
                s.getHttpStatus(),
                s.getLiveDetail(),
                history,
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
                q.isTelemetryConnected(),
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
