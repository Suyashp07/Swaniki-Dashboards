package com.swaniki.dashboard.collector;

import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
import com.swaniki.dashboard.repository.ServiceResourceRepository;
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

    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(6))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public RenderCollectorService(
            ServiceResourceRepository serviceResourceRepository,
            PlanQuotaRepository planQuotaRepository
    ) {
        this.serviceResourceRepository = serviceResourceRepository;
        this.planQuotaRepository = planQuotaRepository;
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
            int matched = 0;

            for (JsonNode item : root) {
                JsonNode svc = item.path("service");
                String name = svc.path("name").asText("");
                String suspended = svc.path("suspended").asText("not_suspended");
                String plan = svc.path("serviceDetails").path("plan").asText("");
                String region = svc.path("serviceDetails").path("region").asText("");

                for (ServiceResourceEntity entity : allServices) {
                    if ("Render".equalsIgnoreCase(entity.getProvider())
                            && !name.isBlank()
                            && entity.getName().toLowerCase().contains(name.toLowerCase())) {
                        if (!plan.isBlank()) {
                            entity.setPlanName("Render " + capitalize(plan));
                        }
                        if (!region.isBlank()) {
                            entity.setHostLocation(capitalize(region));
                        }
                        if ("suspended".equalsIgnoreCase(suspended)) {
                            entity.setStatus("DOWN");
                            entity.setLiveDetail("Suspended on Render");
                        }
                        entity.setTelemetrySource("RENDER_API");
                        entity.setLastSyncedAt(Instant.now());
                        matched++;
                    }
                }
            }

            serviceResourceRepository.saveAll(allServices);
            planQuotaRepository.findAll().stream()
                    .filter(q -> "Render".equalsIgnoreCase(q.getProvider()))
                    .forEach(q -> {
                        q.setTelemetryConnected(true);
                        planQuotaRepository.save(q);
                    });

            log.info("Synced {} Render services via Render API", matched);
            return matched > 0;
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
