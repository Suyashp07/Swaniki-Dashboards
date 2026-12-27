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
import java.net.http.HttpTimeoutException;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class LiveProbeService {

    private static final Logger log = LoggerFactory.getLogger(LiveProbeService.class);
    private static final int MAX_HISTORY = 12;
    private static final Duration DEFAULT_TIMEOUT = Duration.ofSeconds(25);
    private static final Duration RENDER_FREE_TIMEOUT = Duration.ofSeconds(75);
    private static final int FAILURES_BEFORE_DOWN = 2;
    private static final long SLOW_THRESHOLD_MS = 10_000;

    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final ServiceLogService serviceLogService;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final ConcurrentHashMap<Long, Integer> consecutiveFailures = new ConcurrentHashMap<>();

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
        boolean renderFree = isRenderFree(service);
        Duration timeout = renderFree ? RENDER_FREE_TIMEOUT : DEFAULT_TIMEOUT;
        Long serviceKey = service.getId();
        long startNanos = System.nanoTime();
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(service.getEndpointUrl()))
                    .timeout(timeout)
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

            boolean renderSuspended = response.headers()
                    .firstValue("x-render-routing")
                    .map(v -> v.equalsIgnoreCase("suspend-by-user"))
                    .orElse(false)
                    || (response.body() != null && response.body().contains("Service Suspended"));

            String level;
            String message;
            if (renderSuspended) {
                service.setStatus("DOWN");
                service.setLiveDetail("Suspended on Render");
                level = "ERROR";
                message = String.format("Service is suspended on Render (HTTP %d). Resume it in the Render dashboard.", code);
            } else if (code >= 200 && code < 400) {
                int priorFailures = (serviceKey != null) ? consecutiveFailures.getOrDefault(serviceKey, 0) : 0;
                if (serviceKey != null) {
                    consecutiveFailures.remove(serviceKey);
                }

                if (renderFree && (latencyMs > SLOW_THRESHOLD_MS || priorFailures > 0)) {
                    service.setStatus("HEALTHY");
                    service.setLiveDetail("Online (woke up from sleep)");
                    level = "INFO";
                    message = formatWokeUpMessage(latencyMs, service);
                } else if (latencyMs > SLOW_THRESHOLD_MS) {
                    service.setStatus("DEGRADED");
                    level = "WARN";
                    message = formatSlowMessage(latencyMs, service);
                } else {
                    service.setStatus("HEALTHY");
                    level = "INFO";
                    message = formatHealthyMessage(latencyMs, service);
                }
            } else if (renderFree && (code == 502 || code == 503 || code == 504)) {
                int failures = (serviceKey != null)
                        ? consecutiveFailures.merge(serviceKey, 1, Integer::sum)
                        : 1;
                if (failures < FAILURES_BEFORE_DOWN) {
                    service.setStatus("DEGRADED");
                    service.setLiveDetail("Waking up from sleep (Render Free)");
                    level = "WARN";
                    message = String.format(
                            "Service is waking up from sleep or restarting (temporary status %d after %s). Will check again next minute.",
                            code, formatSeconds(latencyMs));
                } else {
                    service.setStatus("DOWN");
                    service.setLiveDetail("Not responding (server error)");
                    level = "ERROR";
                    message = String.format(
                            "Service is still unavailable after %d checks in a row (server returned %d after %s). Please check Render logs.",
                            failures, code, formatSeconds(latencyMs));
                }
            } else {
                service.setStatus("DEGRADED");
                level = "WARN";
                message = formatHttpErrorMessage(code, latencyMs);
            }

            if (projectId == null) return null;
            return ServiceLogService.buildEntry(
                    projectId,
                    service.getId(),
                    service.getName(),
                    service.getProvider(),
                    "LIVE_PROBE",
                    level,
                    code,
                    latencyMs,
                    message
            );
        } catch (Exception ex) {
            long latencyMs = Math.max(1, (System.nanoTime() - startNanos) / 1_000_000);
            int failures = (serviceKey != null)
                    ? consecutiveFailures.merge(serviceKey, 1, Integer::sum)
                    : 1;
            boolean timedOut = ex instanceof HttpTimeoutException;
            log.debug("Probe failed for {} ({}) [attempt={}]: {}",
                    service.getName(), service.getEndpointUrl(), failures, ex.getMessage());

            service.setHttpStatus(0);
            service.setLatencyMs(latencyMs);
            service.setLastSyncedAt(Instant.now());

            String level;
            String message;
            if (failures < FAILURES_BEFORE_DOWN) {
                service.setLiveDetail(
                        renderFree
                                ? (timedOut ? "Waking up from sleep (Render Free)" : "Temporary connection issue — retrying")
                                : (timedOut ? "Temporary timeout — retrying" : "Temporary connection issue — retrying")
                );
                service.setStatus("DEGRADED");
                level = "WARN";
                message = renderFree
                        ? (timedOut
                                ? String.format(
                                        "Taking longer than usual to wake up (no reply after %s). Free Render servers sleep when idle and usually take about 1 minute to start — checking again next minute.",
                                        formatSeconds(latencyMs))
                                : String.format(
                                        "Could not reach the service right now (after %s). Free Render servers sometimes take about 1 minute to wake up — will try again next minute.",
                                        formatSeconds(latencyMs)))
                        : String.format(
                                "Temporary %s after %s — checking again next minute before marking down.",
                                timedOut ? "timeout" : "connection issue",
                                formatSeconds(latencyMs));
            } else {
                service.setLiveDetail(timedOut ? "Not responding (timed out)" : "Unreachable");
                service.setStatus("DOWN");
                level = "ERROR";
                message = formatFailureMessage(renderFree, timedOut, failures, latencyMs);
            }

            if (projectId == null) return null;
            return ServiceLogService.buildEntry(
                    projectId,
                    service.getId(),
                    service.getName(),
                    service.getProvider(),
                    "LIVE_PROBE",
                    level,
                    0,
                    latencyMs,
                    message
            );
        }
    }

    private boolean isRenderFree(ServiceResourceEntity service) {
        String provider = service.getProvider();
        String plan = service.getPlanName();
        String url = service.getEndpointUrl();
        boolean isRender = (provider != null && provider.equalsIgnoreCase("Render"))
                || (url != null && url.toLowerCase().contains(".onrender.com"));
        boolean isFree = plan != null && plan.toLowerCase().contains("free");
        return isRender && isFree;
    }

    private String formatHealthyMessage(long latencyMs, ServiceResourceEntity service) {
        String extras = buildExtras(service);
        return String.format("Running normally. Replied in %s%s.", formatSeconds(latencyMs), extras);
    }

    private String formatWokeUpMessage(long latencyMs, ServiceResourceEntity service) {
        String extras = buildExtras(service);
        return String.format("Back online after waking up from sleep. It took %s to start%s.",
                formatSeconds(latencyMs), extras);
    }

    private String formatSlowMessage(long latencyMs, ServiceResourceEntity service) {
        String extras = buildExtras(service);
        return String.format("Online, but responding slowly (took %s)%s.", formatSeconds(latencyMs), extras);
    }

    private String formatHttpErrorMessage(int code, long latencyMs) {
        if (code == 404) {
            return String.format(
                    "Health check page was not found (error 404 after %s). Please verify the endpoint URL.",
                    formatSeconds(latencyMs));
        }
        if (code >= 500) {
            return String.format(
                    "The server reported an internal error (code %d after %s). Please check the server logs.",
                    code, formatSeconds(latencyMs));
        }
        return String.format(
                "Service responded, but returned an unexpected code (%d after %s).",
                code, formatSeconds(latencyMs));
    }

    private String formatFailureMessage(boolean renderFree, boolean timedOut, int failures, long latencyMs) {
        if (renderFree) {
            return timedOut
                    ? String.format(
                            "Still not responding after %d checks in a row (waited %s this time). It looks stuck or offline — please check Render logs and database status.",
                            failures, formatSeconds(latencyMs))
                    : String.format(
                            "Still unreachable after %d checks in a row (failed after %s). Please check if the service is running in Render.",
                            failures, formatSeconds(latencyMs));
        }
        return timedOut
                ? String.format(
                        "Did not respond within %s (check #%d). The server may be overloaded or offline.",
                        formatSeconds(latencyMs), failures)
                : String.format(
                        "Could not connect to the service (failed after %s, check #%d). Check if the server is running and the URL is correct.",
                        formatSeconds(latencyMs), failures);
    }

    private String buildExtras(ServiceResourceEntity service) {
        List<String> parts = new ArrayList<>();
        if (service.getLiveDetail() != null && !service.getLiveDetail().isBlank()
                && !"Online".equalsIgnoreCase(service.getLiveDetail())) {
            parts.add(service.getLiveDetail());
        }
        if (service.getRamUsedMb() != null) {
            parts.add(String.format("Memory: %.0f MB", service.getRamUsedMb()));
        }
        return parts.isEmpty() ? "" : " — " + String.join(", ", parts);
    }

    private String formatSeconds(long ms) {
        if (ms < 1000) {
            return String.format("%.1fs", ms / 1000.0);
        }
        if (ms < 10_000) {
            return String.format("%.1fs", ms / 1000.0);
        }
        return String.format("%ds", Math.round(ms / 1000.0));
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
                    .connectTimeout(Duration.ofSeconds(10))
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .build();
        } catch (Exception e) {
            return HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        }
    }
}
