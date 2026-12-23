package com.swaniki.dashboard.service;

import com.swaniki.dashboard.dto.*;
import com.swaniki.dashboard.entity.DomainAnalyticsEntity;
import com.swaniki.dashboard.entity.PlanQuotaEntity;
import com.swaniki.dashboard.entity.ProjectEntity;
import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.DomainAnalyticsRepository;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
import com.swaniki.dashboard.repository.ProjectRepository;
import com.swaniki.dashboard.repository.ServiceResourceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Service
public class DashboardService {

    private final ProjectRepository projectRepository;
    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final DomainAnalyticsRepository domainAnalyticsRepository;
    private final ServiceLogService serviceLogService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public DashboardService(
            ProjectRepository projectRepository,
            ServiceResourceRepository serviceResourceRepository,
            PlanQuotaRepository planQuotaRepository,
            DomainAnalyticsRepository domainAnalyticsRepository,
            ServiceLogService serviceLogService
    ) {
        this.projectRepository = projectRepository;
        this.serviceResourceRepository = serviceResourceRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.domainAnalyticsRepository = domainAnalyticsRepository;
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
                Long projectId = service.getProject().getId();
                logs.add(ServiceLogService.buildEntry(
                        projectId,
                        service.getId(),
                        service.getName(),
                        service.getProvider(),
                        "EC2_AGENT",
                        degraded ? "WARN" : "INFO",
                        null,
                        null,
                        String.format(
                                degraded
                                        ? "Warning: Server %s is running low on memory or storage (Memory %.0f/%.0f MB, Storage %.1f/%.1f GB, CPU %.1f%%)."
                                        : "Server %s is running fine (Memory %.0f/%.0f MB, Storage %.1f/%.1f GB, CPU %.1f%%).",
                                request.hostId(), request.ramUsedMb(), request.ramTotalMb(),
                                request.diskUsedGb(), request.diskTotalGb(), request.cpuPercent())
                ));

                if (request.logs() != null) {
                    for (AgentIngestRequest.AgentLogEntry entry : request.logs()) {
                        if (entry == null || entry.message() == null || entry.message().isBlank()) continue;
                        String src = (entry.source() == null || entry.source().isBlank())
                                ? "EC2_APP"
                                : entry.source().trim().toUpperCase();
                        String lvl = normalizeAgentLevel(entry.level(), entry.message());
                        Instant ts = parseInstantOrNow(entry.timestamp());
                        String extId = "ec2:" + request.hostId() + ":" + src + ":"
                                + Integer.toHexString((ts + ":" + entry.message()).hashCode());
                        logs.add(ServiceLogService.buildEntry(
                                projectId,
                                service.getId(),
                                service.getName(),
                                service.getProvider(),
                                src,
                                lvl,
                                null,
                                null,
                                entry.message().trim(),
                                ts,
                                extId
                        ));
                    }
                }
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

    private String normalizeAgentLevel(String rawLevel, String message) {
        if (rawLevel != null) {
            String upper = rawLevel.trim().toUpperCase();
            if ("ERROR".equals(upper) || "WARN".equals(upper) || "INFO".equals(upper)) {
                return upper;
            }
        }
        String lower = message.toLowerCase();
        if (lower.contains("error") || lower.contains("exception") || lower.contains("fatal") || lower.contains("fail")) {
            return "ERROR";
        }
        if (lower.contains("warn")) {
            return "WARN";
        }
        return "INFO";
    }

    private Instant parseInstantOrNow(String iso) {
        if (iso == null || iso.isBlank()) return Instant.now();
        try {
            return Instant.parse(iso.trim());
        } catch (Exception e) {
            return Instant.now();
        }
    }

    private ProjectDto toProjectDto(ProjectEntity p) {
        List<ServiceResourceEntity> services = p.getServices();
        List<DomainAnalyticsDto> analytics = domainAnalyticsRepository.findByProjectId(p.getId()).stream()
                .map(this::toDomainAnalyticsDto)
                .toList();
        return new ProjectDto(
                p.getId(),
                p.getSlug(),
                p.getName(),
                p.getDescription(),
                p.getEnvironment(),
                computeProjectStatus(services),
                services.stream().map(this::toServiceDto).toList(),
                analytics
        );
    }

    private DomainAnalyticsDto toDomainAnalyticsDto(DomainAnalyticsEntity e) {
        List<DomainAnalyticsDto.DailyPoint> daily = List.of();
        List<DomainAnalyticsDto.CountryTraffic> countries = List.of();
        try {
            if (e.getDailyPointsJson() != null && !e.getDailyPointsJson().isBlank()) {
                daily = objectMapper.readValue(e.getDailyPointsJson(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}
        try {
            if (e.getTopCountriesJson() != null && !e.getTopCountriesJson().isBlank()) {
                countries = objectMapper.readValue(e.getTopCountriesJson(), new TypeReference<>() {});
            }
        } catch (Exception ignored) {}

        double cachePct = e.getRequests7d() > 0
                ? Math.round((e.getCachedRequests7d() * 1000.0 / e.getRequests7d())) / 10.0
                : 0.0;

        return new DomainAnalyticsDto(
                e.getDomain(),
                e.getZoneId(),
                e.getPlanName(),
                e.getZoneStatus(),
                e.getSslMode(),
                e.getVisitorsToday(),
                e.getVisitors7d(),
                e.getPageViewsToday(),
                e.getPageViews7d(),
                e.getRequestsToday(),
                e.getRequests7d(),
                e.getCachedRequests7d(),
                cachePct,
                e.getBandwidthBytes7d(),
                e.getCachedBytes7d(),
                e.getThreats7d(),
                e.getStatus2xx7d(),
                e.getStatus3xx7d(),
                e.getStatus4xx7d(),
                e.getStatus5xx7d(),
                daily,
                countries,
                e.getLastSyncedAt()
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
