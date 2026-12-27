package com.swaniki.dashboard.collector;

import com.swaniki.dashboard.dto.DomainAnalyticsDto;
import com.swaniki.dashboard.entity.DomainAnalyticsEntity;
import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.DomainAnalyticsRepository;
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
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;

@Service
public class CloudflareCollectorService {

    private static final Logger log = LoggerFactory.getLogger(CloudflareCollectorService.class);

    @Value("${swaniki.providers.cloudflare.api-token:}")
    private String apiToken;

    @Value("${swaniki.providers.cloudflare.zone-id:}")
    private String configuredZoneId;

    private final ServiceResourceRepository serviceResourceRepository;
    private final DomainAnalyticsRepository domainAnalyticsRepository;
    private final ServiceLogService serviceLogService;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public CloudflareCollectorService(
            ServiceResourceRepository serviceResourceRepository,
            DomainAnalyticsRepository domainAnalyticsRepository,
            ServiceLogService serviceLogService
    ) {
        this.serviceResourceRepository = serviceResourceRepository;
        this.domainAnalyticsRepository = domainAnalyticsRepository;
        this.serviceLogService = serviceLogService;
    }

    @Transactional
    public boolean collect() {
        if (apiToken == null || apiToken.isBlank()) {
            return false;
        }
        List<String> tokens = Arrays.stream(apiToken.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
        if (tokens.isEmpty()) {
            return false;
        }

        List<ServiceResourceEntity> cloudflareServices = serviceResourceRepository.findAll().stream()
                .filter(s -> s.getProject() != null)
                .filter(s -> "Cloudflare".equalsIgnoreCase(s.getProvider())
                        || (s.getHostLocation() != null && s.getHostLocation().toLowerCase().contains("cloudflare"))
                        || (s.getEndpointUrl() != null && (
                                s.getEndpointUrl().toLowerCase().contains("swaniki.com")
                                        || s.getEndpointUrl().toLowerCase().contains("yashhonda.com"))))
                .toList();

        if (cloudflareServices.isEmpty()) {
            return false;
        }

        List<ServiceLogEntity> logs = new ArrayList<>();
        int synced = 0;

        for (ServiceResourceEntity service : cloudflareServices) {
            String domain = extractRootDomain(service);
            if (domain.isBlank()) continue;

            try {
                ZoneMeta zone = null;
                String matchedToken = null;
                for (String token : tokens) {
                    ZoneMeta candidate = resolveZone(token, domain, tokens.size() == 1);
                    if (candidate != null) {
                        zone = candidate;
                        matchedToken = token;
                        break;
                    }
                }
                if (zone == null || matchedToken == null) continue;

                String sslMode = fetchSslMode(matchedToken, zone.zoneId());
                if (collectZoneAnalytics(matchedToken, zone, sslMode, service, logs)) {
                    synced++;
                }
            } catch (Exception e) {
                log.debug("Cloudflare sync failed for {}: {}", domain, e.getMessage());
            }
        }

        if (synced > 0) {
            serviceResourceRepository.saveAll(cloudflareServices);
            serviceLogService.recordAll(logs);
        }

        return synced > 0;
    }

    private boolean collectZoneAnalytics(
            String token,
            ZoneMeta zone,
            String sslMode,
            ServiceResourceEntity service,
            List<ServiceLogEntity> logs
    ) throws Exception {
        LocalDate end = LocalDate.now(ZoneOffset.UTC);
        LocalDate start = end.minusDays(6);

        String query = """
                query ZoneDailyAnalytics($zoneTag: String!, $start: Date!, $end: Date!) {
                  viewer {
                    zones(filter: { zoneTag: $zoneTag }) {
                      httpRequests1dGroups(
                        orderBy: [date_ASC]
                        limit: 14
                        filter: { date_geq: $start, date_leq: $end }
                      ) {
                        dimensions {
                          date
                        }
                        sum {
                          requests
                          cachedRequests
                          pageViews
                          bytes
                          cachedBytes
                          threats
                          countryMap {
                            clientCountryName
                            requests
                            bytes
                            threats
                          }
                          responseStatusMap {
                            edgeResponseStatus
                            requests
                          }
                        }
                        uniq {
                          uniques
                        }
                      }
                    }
                  }
                }
                """;

        Map<String, Object> body = Map.of(
                "query", query,
                "variables", Map.of(
                        "zoneTag", zone.zoneId(),
                        "start", start.toString(),
                        "end", end.toString()
                )
        );

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://api.cloudflare.com/client/v4/graphql"))
                .timeout(Duration.ofSeconds(12))
                .header("Authorization", "Bearer " + token)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            log.warn("Cloudflare GraphQL returned status {}", response.statusCode());
            return false;
        }

        JsonNode root = objectMapper.readTree(response.body());
        JsonNode zones = root.path("data").path("viewer").path("zones");
        if (!zones.isArray() || zones.isEmpty()) {
            return false;
        }

        JsonNode groups = zones.get(0).path("httpRequests1dGroups");
        if (!groups.isArray()) {
            return false;
        }

        long visitors7d = 0;
        long pageViews7d = 0;
        long requests7d = 0;
        long cachedRequests7d = 0;
        long bytes7d = 0;
        long cachedBytes7d = 0;
        long threats7d = 0;
        long s2xx = 0, s3xx = 0, s4xx = 0, s5xx = 0;

        long visitorsToday = 0;
        long pageViewsToday = 0;
        long requestsToday = 0;
        String latestDate = end.toString();

        List<DomainAnalyticsDto.DailyPoint> dailyPoints = new ArrayList<>();
        Map<String, long[]> countryAgg = new HashMap<>();

        for (JsonNode g : groups) {
            String date = g.path("dimensions").path("date").asText("");
            JsonNode sum = g.path("sum");
            long visitors = g.path("uniq").path("uniques").asLong(0);
            long pageViews = sum.path("pageViews").asLong(0);
            long requests = sum.path("requests").asLong(0);
            long cachedRequests = sum.path("cachedRequests").asLong(0);
            long bytes = sum.path("bytes").asLong(0);
            long cachedBytes = sum.path("cachedBytes").asLong(0);
            long threats = sum.path("threats").asLong(0);

            visitors7d += visitors;
            pageViews7d += pageViews;
            requests7d += requests;
            cachedRequests7d += cachedRequests;
            bytes7d += bytes;
            cachedBytes7d += cachedBytes;
            threats7d += threats;

            if (!date.isBlank()) {
                latestDate = date;
                visitorsToday = visitors;
                pageViewsToday = pageViews;
                requestsToday = requests;
            }

            dailyPoints.add(new DomainAnalyticsDto.DailyPoint(
                    date, visitors, pageViews, requests, cachedRequests, bytes, threats
            ));

            for (JsonNode c : sum.path("countryMap")) {
                String code = c.path("clientCountryName").asText("");
                if (code.isBlank()) continue;
                long[] acc = countryAgg.computeIfAbsent(code, k -> new long[3]);
                acc[0] += c.path("requests").asLong(0);
                acc[1] += c.path("bytes").asLong(0);
                acc[2] += c.path("threats").asLong(0);
            }

            for (JsonNode st : sum.path("responseStatusMap")) {
                int code = st.path("edgeResponseStatus").asInt(0);
                long cnt = st.path("requests").asLong(0);
                if (code >= 200 && code < 300) s2xx += cnt;
                else if (code >= 300 && code < 400) s3xx += cnt;
                else if (code >= 400 && code < 500) s4xx += cnt;
                else if (code >= 500) s5xx += cnt;
            }
        }

        List<DomainAnalyticsDto.CountryTraffic> topCountries = countryAgg.entrySet().stream()
                .map(e -> new DomainAnalyticsDto.CountryTraffic(
                        e.getKey(), e.getValue()[0], e.getValue()[1], e.getValue()[2]))
                .sorted(Comparator.comparingLong(DomainAnalyticsDto.CountryTraffic::requests).reversed())
                .limit(8)
                .toList();

        Long projectId = service.getProject().getId();
        DomainAnalyticsEntity entity = domainAnalyticsRepository
                .findByProjectIdAndDomain(projectId, zone.domain())
                .orElseGet(DomainAnalyticsEntity::new);

        entity.setProjectId(projectId);
        entity.setDomain(zone.domain());
        entity.setZoneId(zone.zoneId());
        entity.setPlanName(zone.planName());
        entity.setZoneStatus(zone.status());
        entity.setSslMode(sslMode);
        entity.setVisitorsToday(visitorsToday);
        entity.setVisitors7d(visitors7d);
        entity.setPageViewsToday(pageViewsToday);
        entity.setPageViews7d(pageViews7d);
        entity.setRequestsToday(requestsToday);
        entity.setRequests7d(requests7d);
        entity.setCachedRequests7d(cachedRequests7d);
        entity.setBandwidthBytes7d(bytes7d);
        entity.setCachedBytes7d(cachedBytes7d);
        entity.setThreats7d(threats7d);
        entity.setStatus2xx7d(s2xx);
        entity.setStatus3xx7d(s3xx);
        entity.setStatus4xx7d(s4xx);
        entity.setStatus5xx7d(s5xx);
        entity.setDailyPointsJson(objectMapper.writeValueAsString(dailyPoints));
        entity.setTopCountriesJson(objectMapper.writeValueAsString(topCountries));
        entity.setLastSyncedAt(Instant.now());
        domainAnalyticsRepository.save(entity);

        // Update service bandwidth metric from real Cloudflare edge traffic
        double bwGb = Math.round((bytes7d / (1024.0 * 1024.0 * 1024.0)) * 100.0) / 100.0;
        service.setBandwidthUsedGb(bwGb);

        double cachePct = requests7d > 0 ? (cachedRequests7d * 100.0 / requests7d) : 0.0;
        String level = (s5xx > 0 || threats7d > 0) ? "WARN" : "INFO";
        logs.add(ServiceLogService.buildEntry(
                projectId,
                service.getId(),
                service.getName(),
                "Cloudflare",
                "CLOUDFLARE_EDGE",
                level,
                null,
                null,
                String.format("%s (%s): %d visitors today (%d this week), %d page views this week, %d total requests (%.0f%% served fast from cache). Blocked %d threats and saw %d server errors.",
                        zone.domain(), zone.planName(), visitorsToday, visitors7d, pageViews7d,
                        requests7d, cachePct, threats7d, s5xx),
                Instant.now(),
                String.format("cf:%s:%s:%d:%d:%d", zone.domain(), latestDate, visitorsToday, requestsToday, threats7d)
        ));

        return true;
    }

    private ZoneMeta resolveZone(String token, String domain, boolean allowConfiguredZoneId) {
        try {
            String url = (allowConfiguredZoneId && configuredZoneId != null && !configuredZoneId.isBlank())
                    ? "https://api.cloudflare.com/client/v4/zones/" + URLEncoder.encode(configuredZoneId.trim(), StandardCharsets.UTF_8)
                    : "https://api.cloudflare.com/client/v4/zones?name=" + URLEncoder.encode(domain, StandardCharsets.UTF_8);

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + token)
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) return null;

            JsonNode root = objectMapper.readTree(resp.body());
            if (!root.path("success").asBoolean(false)) return null;

            JsonNode result = root.path("result");
            JsonNode zone = result.isArray() ? (result.isEmpty() ? null : result.get(0)) : result;
            if (zone == null || zone.isMissingNode()) return null;

            return new ZoneMeta(
                    zone.path("id").asText(""),
                    zone.path("name").asText(domain),
                    zone.path("status").asText("active"),
                    zone.path("plan").path("name").asText("Cloudflare")
            );
        } catch (Exception e) {
            return null;
        }
    }

    private String fetchSslMode(String token, String zoneId) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.cloudflare.com/client/v4/zones/" + zoneId + "/settings/ssl"))
                    .timeout(Duration.ofSeconds(8))
                    .header("Authorization", "Bearer " + token)
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(resp.body());
                return root.path("result").path("value").asText("unknown");
            }
        } catch (Exception ignored) {
        }
        return "unknown";
    }

    private String extractRootDomain(ServiceResourceEntity service) {
        if (service.getEndpointUrl() != null && !service.getEndpointUrl().isBlank()) {
            try {
                String host = URI.create(service.getEndpointUrl().trim()).getHost();
                if (host != null && !host.isBlank()) {
                    String[] parts = host.split("\\.");
                    if (parts.length >= 2) {
                        return parts[parts.length - 2] + "." + parts[parts.length - 1];
                    }
                    return host;
                }
            } catch (Exception ignored) {
            }
        }
        return "";
    }

    private record ZoneMeta(String zoneId, String domain, String status, String planName) {}
}
