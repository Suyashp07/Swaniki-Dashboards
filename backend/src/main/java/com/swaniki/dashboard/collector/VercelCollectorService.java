package com.swaniki.dashboard.collector;

import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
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
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class VercelCollectorService {

    private static final Logger log = LoggerFactory.getLogger(VercelCollectorService.class);

    @Value("${swaniki.providers.vercel.token:}")
    private String vercelToken;

    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final ServiceLogService serviceLogService;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public VercelCollectorService(
            ServiceResourceRepository serviceResourceRepository,
            PlanQuotaRepository planQuotaRepository,
            ServiceLogService serviceLogService
    ) {
        this.serviceResourceRepository = serviceResourceRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.serviceLogService = serviceLogService;
    }

    @Transactional
    public boolean collect() {
        if (vercelToken == null || vercelToken.isBlank()) {
            return false;
        }
        String token = vercelToken.trim();

        JsonNode root = getJson("https://api.vercel.com/v6/deployments?limit=20", token);
        if (root == null || !root.path("deployments").isArray()) {
            return false;
        }

        List<ServiceResourceEntity> vercelServices = serviceResourceRepository.findAll().stream()
                .filter(s -> "Vercel".equalsIgnoreCase(s.getProvider()))
                .toList();

        List<ServiceLogEntity> logs = new ArrayList<>();
        Set<Long> fetchedEventsForService = new HashSet<>();
        int matchedCount = 0;

        for (JsonNode dep : root.path("deployments")) {
            String uid = dep.path("uid").asText("");
            String projectName = dep.path("name").asText("");
            String state = dep.path("state").asText(dep.path("readyState").asText(""));
            String url = dep.path("url").asText("");
            if (uid.isBlank() || projectName.isBlank()) continue;

            ServiceResourceEntity target = matchVercelService(vercelServices, projectName, url);
            if (target == null || target.getProject() == null) continue;

            Long projectId = target.getProject().getId();
            target.setTelemetrySource("VERCEL_API");
            target.setLastSyncedAt(Instant.now());
            if ("ERROR".equalsIgnoreCase(state)) {
                target.setStatus("DOWN");
                target.setLiveDetail("Vercel deploy failed");
            }

            long createdMs = dep.path("created").asLong(0);
            Instant ts = createdMs > 0 ? Instant.ofEpochMilli(createdMs) : Instant.now();
            String branch = dep.path("meta").path("githubCommitRef").asText("");
            String commitMsg = dep.path("meta").path("githubCommitMessage").asText("").replace("\n", " ").trim();
            String targetEnv = dep.path("target").asText("preview");

            String friendlyState = switch (state.toUpperCase()) {
                case "READY" -> "is live";
                case "BUILDING", "INITIALIZING", "QUEUED" -> "is being published";
                case "ERROR" -> "failed to publish";
                case "CANCELED" -> "was canceled";
                default -> state.toLowerCase();
            };
            String friendlyEnv = "production".equalsIgnoreCase(targetEnv) ? "live site" : "preview";
            StringBuilder msg = new StringBuilder("Website update ")
                    .append(friendlyState)
                    .append(" (").append(friendlyEnv).append(")");
            if (!branch.isBlank()) msg.append(" from ").append(branch);
            if (!commitMsg.isBlank()) msg.append(" — \"").append(commitMsg).append("\"");

            String level = "ERROR".equalsIgnoreCase(state) ? "ERROR"
                    : "CANCELED".equalsIgnoreCase(state) ? "WARN"
                    : "INFO";

            logs.add(ServiceLogService.buildEntry(
                    projectId,
                    target.getId(),
                    target.getName(),
                    "Vercel",
                    "VERCEL_DEPLOY",
                    level,
                    null,
                    null,
                    msg.toString(),
                    ts,
                    "vercel-deploy:" + uid + ":" + state
            ));

            if (fetchedEventsForService.add(target.getId())) {
                collectDeploymentEvents(token, uid, projectId, target, logs);
            }
            matchedCount++;
        }

        if (matchedCount > 0) {
            serviceResourceRepository.saveAll(vercelServices);
        }
        serviceLogService.recordAll(logs);
        planQuotaRepository.findAll().stream()
                .filter(q -> "Vercel".equalsIgnoreCase(q.getProvider()))
                .forEach(q -> {
                    q.setTelemetryConnected(true);
                    planQuotaRepository.save(q);
                });

        return true;
    }

    private void collectDeploymentEvents(
            String token,
            String deploymentId,
            Long projectId,
            ServiceResourceEntity target,
            List<ServiceLogEntity> logs
    ) {
        String url = "https://api.vercel.com/v3/deployments/"
                + URLEncoder.encode(deploymentId, StandardCharsets.UTF_8)
                + "/events?limit=25";
        JsonNode events = getJson(url, token);
        if (events == null || !events.isArray()) return;

        for (JsonNode ev : events) {
            String text = ev.path("text").asText(ev.path("payload").path("text").asText("")).trim();
            if (text.isBlank()) continue;

            String type = ev.path("type").asText("stdout").toLowerCase();
            String serial = ev.path("serial").asText(ev.path("id").asText(""));
            long createdMs = ev.path("created").asLong(0);
            Instant ts = createdMs > 0 ? Instant.ofEpochMilli(createdMs) : Instant.now();

            String source = type.contains("stderr") || type.contains("error") ? "VERCEL_BUILD" : "VERCEL_BUILD";
            String level = type.contains("stderr") || text.toLowerCase().contains("error") ? "ERROR" : "INFO";

            logs.add(ServiceLogService.buildEntry(
                    projectId,
                    target.getId(),
                    target.getName(),
                    "Vercel",
                    source,
                    level,
                    null,
                    null,
                    text,
                    ts,
                    serial.isBlank() ? null : "vercel-event:" + deploymentId + ":" + serial
            ));
        }
    }

    private ServiceResourceEntity matchVercelService(
            List<ServiceResourceEntity> services,
            String vercelProjectName,
            String deployUrl
    ) {
        String normProj = vercelProjectName.toLowerCase().replace("-", " ");
        for (ServiceResourceEntity s : services) {
            String slug = s.getProject() != null ? s.getProject().getSlug().toLowerCase() : "";
            String svcName = s.getName().toLowerCase();
            if (svcName.contains(normProj)
                    || slug.contains(vercelProjectName.toLowerCase())
                    || (vercelProjectName.toLowerCase().contains("hiring") && svcName.contains("hiring"))
                    || (vercelProjectName.toLowerCase().contains("attendance") && svcName.contains("attendance"))) {
                return s;
            }
            if (s.getEndpointUrl() != null && !deployUrl.isBlank()
                    && s.getEndpointUrl().toLowerCase().contains(deployUrl.toLowerCase())) {
                return s;
            }
        }
        return null;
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
                log.debug("Vercel API {} returned status {}", url, response.statusCode());
                return null;
            }
            return objectMapper.readTree(response.body());
        } catch (Exception e) {
            log.debug("Vercel API call failed for {}: {}", url, e.getMessage());
            return null;
        }
    }
}
