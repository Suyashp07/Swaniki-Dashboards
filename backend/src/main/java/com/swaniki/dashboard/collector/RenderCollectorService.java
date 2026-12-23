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
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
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
            .connectTimeout(Duration.ofSeconds(8))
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

        List<String> tokens = Arrays.stream(apiKey.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
        if (tokens.isEmpty()) {
            return false;
        }

        List<ServiceResourceEntity> allServices = serviceResourceRepository.findAll();
        List<ServiceLogEntity> logs = new ArrayList<>();
        int synced = 0;

        for (String token : tokens) {
            synced += collectForToken(token, allServices, logs);
        }

        if (synced > 0) {
            serviceResourceRepository.saveAll(allServices);
            serviceLogService.recordAll(logs);
            planQuotaRepository.findAll().stream()
                    .filter(q -> "Render".equalsIgnoreCase(q.getProvider()))
                    .forEach(q -> {
                        q.setTelemetryConnected(true);
                        planQuotaRepository.save(q);
                    });
        }

        log.info("Synced {} Render services and {} log/event/deploy records via Render API", synced, logs.size());
        return synced > 0;
    }

    private int collectForToken(String token, List<ServiceResourceEntity> allServices, List<ServiceLogEntity> logs) {
        try {
            JsonNode root = getJson("https://api.render.com/v1/services?limit=20", token);
            if (root == null || !root.isArray()) {
                return 0;
            }

            int synced = 0;
            for (JsonNode item : root) {
                JsonNode svc = item.path("service");
                String svcId = svc.path("id").asText("");
                String ownerId = svc.path("ownerId").asText("");
                String name = svc.path("name").asText("");
                if (name.isBlank()) continue;
                if (name.toLowerCase().contains("mini-online-store")) continue;

                String suspended = svc.path("suspended").asText("not_suspended");
                String plan = svc.path("serviceDetails").path("plan").asText("");
                String region = svc.path("serviceDetails").path("region").asText("");
                String serviceUrl = svc.path("serviceDetails").path("url").asText("");

                ServiceResourceEntity target = findMatchingService(allServices, name, serviceUrl);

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
                    target = serviceResourceRepository.save(target);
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

                if (target.getProject() != null && !svcId.isBlank()) {
                    Long projectId = target.getProject().getId();
                    collectRuntimeAndBuildLogs(token, ownerId, svcId, projectId, target, logs);
                    collectServiceEvents(token, svcId, projectId, target, logs);
                    collectDeploys(token, svcId, projectId, target, logs);
                }
                synced++;
            }
            return synced;
        } catch (Exception e) {
            log.debug("Render API sync failed: {}", e.getMessage());
            return 0;
        }
    }

    private ServiceResourceEntity findMatchingService(
            List<ServiceResourceEntity> allServices,
            String renderName,
            String serviceUrl
    ) {
        String renderHost = extractHost(serviceUrl);
        return allServices.stream()
                .filter(e -> "Render".equalsIgnoreCase(e.getProvider()))
                .filter(e -> {
                    if (e.getName().toLowerCase().contains(renderName.toLowerCase())) {
                        return true;
                    }
                    if (!renderHost.isBlank() && e.getEndpointUrl() != null) {
                        return extractHost(e.getEndpointUrl()).equalsIgnoreCase(renderHost);
                    }
                    return false;
                })
                .sorted(java.util.Comparator.comparingInt(e ->
                        (e.getProject() != null && "render-workspace".equals(e.getProject().getSlug())) ? 1 : 0))
                .findFirst()
                .orElse(null);
    }

    private void collectRuntimeAndBuildLogs(
            String token,
            String ownerId,
            String svcId,
            Long projectId,
            ServiceResourceEntity target,
            List<ServiceLogEntity> logs
    ) {
        if (ownerId.isBlank()) return;
        String url = "https://api.render.com/v1/logs?ownerId="
                + URLEncoder.encode(ownerId, StandardCharsets.UTF_8)
                + "&resource=" + URLEncoder.encode(svcId, StandardCharsets.UTF_8)
                + "&limit=30";

        JsonNode root = getJson(url, token);
        if (root == null || !root.path("logs").isArray()) return;

        for (JsonNode entry : root.path("logs")) {
            String logId = entry.path("id").asText("");
            String message = entry.path("message").asText("").trim();
            if (message.isBlank()) continue;

            String type = "app";
            String rawLevel = "info";
            for (JsonNode lbl : entry.path("labels")) {
                String lblName = lbl.path("name").asText("");
                String lblVal = lbl.path("value").asText("");
                if ("type".equalsIgnoreCase(lblName) && !lblVal.isBlank()) {
                    type = lblVal.toLowerCase();
                } else if ("level".equalsIgnoreCase(lblName) && !lblVal.isBlank()) {
                    rawLevel = lblVal.toLowerCase();
                }
            }

            String source = switch (type) {
                case "build" -> "RENDER_BUILD";
                case "request" -> "RENDER_HTTP";
                default -> "RENDER_APP";
            };
            String level = normalizeLogLevel(rawLevel, message);
            Instant ts = parseInstant(entry.path("timestamp").asText(null));
            String extId = logId.isBlank() ? null : "render-log:" + logId;

            logs.add(ServiceLogService.buildEntry(
                    projectId,
                    target.getId(),
                    target.getName(),
                    "Render",
                    source,
                    level,
                    null,
                    null,
                    message,
                    ts,
                    extId
            ));
        }
    }

    private void collectServiceEvents(
            String token,
            String svcId,
            Long projectId,
            ServiceResourceEntity target,
            List<ServiceLogEntity> logs
    ) {
        String url = "https://api.render.com/v1/services/"
                + URLEncoder.encode(svcId, StandardCharsets.UTF_8)
                + "/events?limit=15";
        JsonNode root = getJson(url, token);
        if (root == null || !root.isArray()) return;

        for (JsonNode item : root) {
            JsonNode ev = item.path("event");
            String evId = ev.path("id").asText("");
            String type = ev.path("type").asText("");
            if (type.isBlank()) continue;

            JsonNode details = ev.path("details");
            StringBuilder msg = new StringBuilder("Event: ").append(type);
            if (details.hasNonNull("deployStatus")) {
                msg.append(" (deploy=").append(details.path("deployStatus").asText()).append(")");
            } else if (details.hasNonNull("buildStatus")) {
                msg.append(" (build=").append(details.path("buildStatus").asText()).append(")");
            } else if (details.hasNonNull("reason") && !details.path("reason").isEmpty()) {
                msg.append(" — ").append(details.path("reason").toString());
            }

            String lower = msg.toString().toLowerCase();
            String level = (lower.contains("fail") || lower.contains("crash") || lower.contains("oom"))
                    ? "ERROR"
                    : (lower.contains("suspend") || lower.contains("cancel")) ? "WARN" : "INFO";

            Instant ts = parseInstant(ev.path("timestamp").asText(null));
            String extId = evId.isBlank() ? null : "render-event:" + evId;

            logs.add(ServiceLogService.buildEntry(
                    projectId,
                    target.getId(),
                    target.getName(),
                    "Render",
                    "RENDER_EVENT",
                    level,
                    null,
                    null,
                    msg.toString(),
                    ts,
                    extId
            ));
        }
    }

    private void collectDeploys(
            String token,
            String svcId,
            Long projectId,
            ServiceResourceEntity target,
            List<ServiceLogEntity> logs
    ) {
        String url = "https://api.render.com/v1/services/"
                + URLEncoder.encode(svcId, StandardCharsets.UTF_8)
                + "/deploys?limit=10";
        JsonNode root = getJson(url, token);
        if (root == null || !root.isArray()) return;

        for (JsonNode item : root) {
            JsonNode dep = item.path("deploy");
            String depId = dep.path("id").asText("");
            String status = dep.path("status").asText("");
            if (depId.isBlank() || status.isBlank()) continue;

            String trigger = dep.path("trigger").asText("");
            String commitMsg = dep.path("commit").path("message").asText("").replace("\n", " ").trim();
            String commitSha = dep.path("commit").path("id").asText("");
            String shortSha = commitSha.length() > 7 ? commitSha.substring(0, 7) : commitSha;

            StringBuilder msg = new StringBuilder("Deploy ").append(status);
            if (!trigger.isBlank()) msg.append(" via ").append(trigger);
            if (!shortSha.isBlank()) msg.append(" [").append(shortSha).append("]");
            if (!commitMsg.isBlank()) msg.append(": ").append(commitMsg);

            String level = status.contains("failed") ? "ERROR"
                    : status.contains("canceled") || status.contains("deactivated") ? "WARN"
                    : "INFO";

            String tsText = dep.path("finishedAt").asText(null);
            if (tsText == null || tsText.isBlank()) {
                tsText = dep.path("updatedAt").asText(dep.path("createdAt").asText(null));
            }
            Instant ts = parseInstant(tsText);

            logs.add(ServiceLogService.buildEntry(
                    projectId,
                    target.getId(),
                    target.getName(),
                    "Render",
                    "RENDER_DEPLOY",
                    level,
                    null,
                    null,
                    msg.toString(),
                    ts,
                    "render-deploy:" + depId + ":" + status
            ));
        }
    }

    private JsonNode getJson(String url, String token) {
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + token)
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.debug("Render API {} returned status {}", url, response.statusCode());
                return null;
            }
            return objectMapper.readTree(response.body());
        } catch (Exception e) {
            log.debug("Render API call failed for {}: {}", url, e.getMessage());
            return null;
        }
    }

    private String normalizeLogLevel(String rawLevel, String message) {
        String lowerMsg = message.toLowerCase();
        if ("error".equals(rawLevel) || "fatal".equals(rawLevel) || lowerMsg.contains("error") || lowerMsg.contains("exception")) {
            return "ERROR";
        }
        if ("warn".equals(rawLevel) || "warning".equals(rawLevel) || lowerMsg.contains("warn")) {
            return "WARN";
        }
        return "INFO";
    }

    private Instant parseInstant(String iso) {
        if (iso == null || iso.isBlank()) return Instant.now();
        try {
            return Instant.parse(iso);
        } catch (Exception e) {
            return Instant.now();
        }
    }

    private String extractHost(String url) {
        if (url == null || url.isBlank()) return "";
        try {
            String host = URI.create(url.trim()).getHost();
            return host != null ? host : "";
        } catch (Exception e) {
            return "";
        }
    }

    private String capitalize(String val) {
        if (val == null || val.isEmpty()) return val;
        return Character.toUpperCase(val.charAt(0)) + val.substring(1);
    }
}
