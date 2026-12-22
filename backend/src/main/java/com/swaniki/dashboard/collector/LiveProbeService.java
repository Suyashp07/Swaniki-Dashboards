package com.swaniki.dashboard.collector;

import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
import com.swaniki.dashboard.repository.ServiceResourceRepository;
import com.swaniki.dashboard.service.ServiceLogService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CompletableFuture;

@Service
public class LiveProbeService {

    private static final Logger log = LoggerFactory.getLogger(LiveProbeService.class);
    private static final int MAX_HISTORY = 12;

    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final ServiceLogService serviceLogService;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public LiveProbeService(
            ServiceResourceRepository serviceResourceRepository,
            PlanQuotaRepository planQuotaRepository,
            ServiceLogService serviceLogService
    ) {
        this.serviceResourceRepository = serviceResourceRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.serviceLogService = serviceLogService;
        this.httpClient = buildHttpClient();
    }

    @Transactional
    public int probeAllServices() {
        List<ServiceResourceEntity> services = serviceResourceRepository.findAll();
        List<ServiceResourceEntity> probeTargets = services.stream()
                .filter(s -> s.getEndpointUrl() != null && !s.getEndpointUrl().isBlank())
                .toList();

        java.util.Map<Long, Long> serviceProjectIds = new java.util.HashMap<>();
        for (ServiceResourceEntity s : services) {
            if (s.getId() != null && s.getProject() != null) {
                serviceProjectIds.put(s.getId(), s.getProject().getId());
            }
        }

        List<CompletableFuture<ServiceLogEntity>> futures = probeTargets.stream()
                .map(service -> CompletableFuture.supplyAsync(() ->
                        probeSingle(service, serviceProjectIds.get(service.getId()))))
                .toList();

        List<ServiceLogEntity> logs = new ArrayList<>();
        for (CompletableFuture<ServiceLogEntity> future : futures) {
            ServiceLogEntity entry = future.join();
            if (entry != null) {
                logs.add(entry);
            }
        }

        for (ServiceResourceEntity s : services) {
            if (s.getEndpointUrl() == null || s.getEndpointUrl().isBlank()) {
                Long projectId = serviceProjectIds.get(s.getId());
                if (projectId != null) {
                    logs.add(ServiceLogService.buildEntry(
                            projectId,
                            s.getId(),
                            s.getName(),
                            s.getProvider(),
                            "LIVE_PROBE",
                            "WARN",
                            null,
                            null,
                            "No endpoint URL configured; HTTP probe skipped (awaiting provider API or URL)"
                    ));
                }
            }
        }

        serviceResourceRepository.saveAll(probeTargets);
        serviceLogService.recordAll(logs);

        // Aggregate any live Render RAM reported by /health endpoints into Render PlanQuota
        double renderRamUsed = services.stream()
                .filter(s -> "Render".equalsIgnoreCase(s.getProvider()) && s.getRamUsedMb() != null)
                .mapToDouble(ServiceResourceEntity::getRamUsedMb)
                .sum();
        if (renderRamUsed > 0) {
            planQuotaRepository.findAll().stream()
                    .filter(q -> "Render".equalsIgnoreCase(q.getProvider()))
                    .forEach(q -> {
                        q.setRamUsedMb(renderRamUsed);
                        planQuotaRepository.save(q);
                    });
        }

        return probeTargets.size();
    }

    private ServiceLogEntity probeSingle(ServiceResourceEntity service, Long projectId) {
        long startNanos = System.nanoTime();
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(service.getEndpointUrl()))
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            long latencyMs = Math.max(1, (System.nanoTime() - startNanos) / 1_000_000);
            int code = response.statusCode();

            service.setHttpStatus(code);
            service.setLatencyMs(latencyMs);
            service.setLastSyncedAt(Instant.now());
            service.setLatencyHistory(appendHistory(service.getLatencyHistory(), latencyMs));
            applyHealthPayload(service, response.body());

            if ("UNCONNECTED".equals(service.getTelemetrySource())) {
                service.setTelemetrySource("LIVE_PROBE");
            }

            String level;
            if (code >= 200 && code < 400) {
                if (latencyMs > 3000) {
                    service.setStatus("DEGRADED");
                    level = "WARN";
                } else {
                    service.setStatus("HEALTHY");
                    level = "INFO";
                }
            } else {
                service.setStatus("DEGRADED");
                level = "WARN";
            }

            if (projectId == null) return null;
            String detail = service.getLiveDetail() != null ? " — " + service.getLiveDetail() : "";
            String ramInfo = service.getRamUsedMb() != null
                    ? String.format(" (RAM %.0f MB)", service.getRamUsedMb())
                    : "";
            return ServiceLogService.buildEntry(
                    projectId,
                    service.getId(),
                    service.getName(),
                    service.getProvider(),
                    "LIVE_PROBE",
                    level,
                    code,
                    latencyMs,
                    String.format("GET %s -> HTTP %d in %dms%s%s",
                            service.getEndpointUrl(), code, latencyMs, detail, ramInfo)
            );
        } catch (Exception ex) {
            long latencyMs = Math.max(1, (System.nanoTime() - startNanos) / 1_000_000);
            log.debug("Probe failed for {} ({}): {}", service.getName(), service.getEndpointUrl(), ex.getMessage());
            service.setHttpStatus(0);
            service.setLatencyMs(latencyMs);
            service.setLastSyncedAt(Instant.now());
            service.setLiveDetail("Unreachable");
            service.setStatus("DOWN");

            if (projectId == null) return null;
            String errMsg = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
            return ServiceLogService.buildEntry(
                    projectId,
                    service.getId(),
                    service.getName(),
                    service.getProvider(),
                    "LIVE_PROBE",
                    "ERROR",
                    0,
                    latencyMs,
                    String.format("GET %s failed after %dms: %s",
                            service.getEndpointUrl(), latencyMs, errMsg)
            );
        }
    }

    private void applyHealthPayload(ServiceResourceEntity service, String body) {
        if (body == null || body.isBlank() || !body.trim().startsWith("{")) {
            service.setLiveDetail("Online");
            return;
        }
        try {
            JsonNode json = objectMapper.readTree(body);
            if (json.has("memoryMb") && json.get("memoryMb").isNumber()) {
                service.setRamUsedMb(json.get("memoryMb").asDouble());
                if (json.has("memoryLimitMb") && json.get("memoryLimitMb").isNumber()) {
                    service.setRamLimitMb(json.get("memoryLimitMb").asDouble());
                }
            }
            if (json.has("dbMode")) {
                boolean ok = json.path("ok").asBoolean(false);
                String dbMode = json.path("dbMode").asText("db");
                service.setLiveDetail(ok ? ("DB: " + dbMode + " OK") : ("DB: " + json.path("code").asText("ERROR")));
                return;
            }
            if (json.has("engine") && json.has("status")) {
                service.setLiveDetail(json.path("engine").asText() + ": " + json.path("status").asText());
                return;
            }
            if (json.has("service") && json.path("ok").asBoolean(false)) {
                service.setLiveDetail("API OK");
                return;
            }
        } catch (Exception ignored) {
            // Fall through to generic Online
        }
        service.setLiveDetail("Online");
    }

    private String appendHistory(String existing, long latest) {
        List<String> items = new ArrayList<>();
        if (existing != null && !existing.isBlank()) {
            items.addAll(Arrays.asList(existing.split(",")));
        }
        items.add(String.valueOf(latest));
        if (items.size() > MAX_HISTORY) {
            items = items.subList(items.size() - MAX_HISTORY, items.size());
        }
        return String.join(",", items);
    }

    private HttpClient buildHttpClient() {
        try {
            TrustManager[] trustAll = new TrustManager[]{
                    new X509TrustManager() {
                        public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                        public void checkClientTrusted(X509Certificate[] certs, String authType) {}
                        public void checkServerTrusted(X509Certificate[] certs, String authType) {}
                    }
            };
            SSLContext sslContext = SSLContext.getInstance("TLS");
            sslContext.init(null, trustAll, new java.security.SecureRandom());
            return HttpClient.newBuilder()
                    .sslContext(sslContext)
                    .connectTimeout(Duration.ofSeconds(4))
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .build();
        } catch (Exception e) {
            return HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
        }
    }
}
