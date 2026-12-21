package com.swaniki.dashboard.collector;

import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.ServiceResourceRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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

@Service
public class LiveProbeService {

    private static final Logger log = LoggerFactory.getLogger(LiveProbeService.class);
    private static final int MAX_HISTORY = 12;

    private final ServiceResourceRepository serviceResourceRepository;
    private final HttpClient httpClient;

    public LiveProbeService(ServiceResourceRepository serviceResourceRepository) {
        this.serviceResourceRepository = serviceResourceRepository;
        this.httpClient = buildHttpClient();
    }

    @Transactional
    public int probeAllServices() {
        List<ServiceResourceEntity> services = serviceResourceRepository.findAll();
        int probed = 0;

        for (ServiceResourceEntity service : services) {
            if (service.getEndpointUrl() == null || service.getEndpointUrl().isBlank()) {
                continue;
            }
            probeSingle(service);
            probed++;
        }

        serviceResourceRepository.saveAll(services);
        return probed;
    }

    private void probeSingle(ServiceResourceEntity service) {
        long startNanos = System.nanoTime();
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(service.getEndpointUrl()))
                    .timeout(Duration.ofSeconds(8))
                    .GET()
                    .build();

            HttpResponse<Void> response = httpClient.send(request, HttpResponse.BodyHandlers.discarding());
            long latencyMs = Math.max(1, (System.nanoTime() - startNanos) / 1_000_000);
            int code = response.statusCode();

            service.setHttpStatus(code);
            service.setLatencyMs(latencyMs);
            service.setLastSyncedAt(Instant.now());
            service.setLatencyHistory(appendHistory(service.getLatencyHistory(), latencyMs));

            if ("UNCONNECTED".equals(service.getTelemetrySource())) {
                service.setTelemetrySource("LIVE_PROBE");
            }

            if (code >= 200 && code < 400) {
                service.setStatus(latencyMs > 2500 ? "DEGRADED" : "HEALTHY");
            } else {
                service.setStatus("DEGRADED");
            }
        } catch (Exception ex) {
            long latencyMs = Math.max(1, (System.nanoTime() - startNanos) / 1_000_000);
            log.debug("Probe failed for {} ({}): {}", service.getName(), service.getEndpointUrl(), ex.getMessage());
            service.setHttpStatus(0);
            service.setLatencyMs(latencyMs);
            service.setLastSyncedAt(Instant.now());
            service.setStatus("DOWN");
        }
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
                    .connectTimeout(Duration.ofSeconds(6))
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .build();
        } catch (Exception e) {
            return HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();
        }
    }
}
