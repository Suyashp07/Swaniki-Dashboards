package com.swaniki.dashboard.collector;

import com.swaniki.dashboard.entity.ProjectEntity;
import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
import com.swaniki.dashboard.repository.ProjectRepository;
import com.swaniki.dashboard.repository.ServiceResourceRepository;
import com.swaniki.dashboard.service.ServiceLogService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Service
public class RenderCollectorService {

    private static final Logger log = LoggerFactory.getLogger(RenderCollectorService.class);

    @Value("${swaniki.providers.render.api-key:}")
    private String apiKey;

    private final ProjectRepository projectRepository;
    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final ServiceLogService serviceLogService;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(6))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public RenderCollectorService(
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

    @Transactional
    public boolean collect() {
        if (apiKey == null || apiKey.isBlank()) {
            return false;
        }

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.render.com/v1/services?limit=20"))
                    .timeout(Duration.ofSeconds(8))
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Render API returned status {}", response.statusCode());
                return false;
            }

            JsonNode root = objectMapper.readTree(response.body());
            if (!root.isArray()) {
                return false;
            }

            List<ServiceResourceEntity> allServices = serviceResourceRepository.findAll();
            List<ServiceLogEntity> logs = new java.util.ArrayList<>();
            int synced = 0;

            for (JsonNode item : root) {
                JsonNode svc = item.path("service");
                String name = svc.path("name").asText("");
                if (name.isBlank()) continue;

                String suspended = svc.path("suspended").asText("not_suspended");
                String plan = svc.path("serviceDetails").path("plan").asText("");
                String region = svc.path("serviceDetails").path("region").asText("");
                String serviceUrl = svc.path("serviceDetails").path("url").asText("");

                ServiceResourceEntity target = allServices.stream()
                        .filter(e -> "Render".equalsIgnoreCase(e.getProvider())
                                && e.getName().toLowerCase().contains(name.toLowerCase()))
                        .findFirst()
                        .orElse(null);

                if (target == null) {
                    ProjectEntity renderProject = projectRepository.findBySlug("render-workspace")
                            .orElseGet(() -> {
                                ProjectEntity p = new ProjectEntity();
                                p.setSlug("render-workspace");
                                p.setName("Render Account Services");
                                p.setDescription("Live services discovered from your Render API key.");
                                p.setEnvironment("Production");
                                p.setStatus("HEALTHY");
                                return projectRepository.save(p);
                            });

                    target = new ServiceResourceEntity();
                    target.setProject(renderProject);
                    target.setName(name);
                    target.setRole("Service");
                    target.setProvider("Render");
                    target.setHostLocation(region.isBlank() ? "Render" : capitalize(region));
                    target.setEndpointUrl(serviceUrl.isBlank() ? null : serviceUrl);
                    target.setPlanName(plan.isBlank() ? "Render" : "Render " + capitalize(plan));
                    target.setStatus("HEALTHY");
                    target.setTelemetrySource("RENDER_API");
                    if ("free".equalsIgnoreCase(plan)) {
                        target.setRamLimitMb(512.0);
                    }
                    allServices.add(target);
                } else {
                    if (!plan.isBlank()) {
                        target.setPlanName("Render " + capitalize(plan));
                    }
                    if (!region.isBlank()) {
                        target.setHostLocation(capitalize(region));
                    }
                    target.setTelemetrySource("RENDER_API");
                }

                if ("suspended".equalsIgnoreCase(suspended)) {
                    target.setStatus("DOWN");
                    target.setLiveDetail("Suspended on Render");
                }
                target.setLastSyncedAt(Instant.now());
                if (target.getProject() != null) {
                    boolean isSuspended = "suspended".equalsIgnoreCase(suspended);
                    logs.add(ServiceLogService.buildEntry(
                            target.getProject().getId(),
                            target.getId(),
                            target.getName(),
                            "Render",
                            "RENDER_API",
                            isSuspended ? "ERROR" : "INFO",
                            null,
                            null,
                            String.format("Render API synced (%s, region=%s, state=%s)",
                                    target.getPlanName(),
                                    region.isBlank() ? "unknown" : region,
                                    suspended)
                    ));
                }
                synced++;
            }

            serviceResourceRepository.saveAll(allServices);
            serviceLogService.recordAll(logs);
            planQuotaRepository.findAll().stream()
                    .filter(q -> "Render".equalsIgnoreCase(q.getProvider()))
                    .forEach(q -> {
                        q.setTelemetryConnected(true);
                        planQuotaRepository.save(q);
                    });

            log.info("Synced {} Render services via Render API", synced);
            return synced > 0;
        } catch (Exception e) {
            log.debug("Render API sync failed: {}", e.getMessage());
            return false;
        }
    }

    private String capitalize(String val) {
        if (val == null || val.isEmpty()) return val;
        return Character.toUpperCase(val.charAt(0)) + val.substring(1);
    }
}
