package com.swaniki.dashboard.controller;

import com.swaniki.dashboard.collector.LiveProbeService;
import com.swaniki.dashboard.dto.AgentIngestRequest;
import com.swaniki.dashboard.dto.OverviewResponse;
import com.swaniki.dashboard.dto.ServiceLogDto;
import com.swaniki.dashboard.service.DashboardService;
import com.swaniki.dashboard.service.ServiceLogService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class DashboardController {

    private final DashboardService dashboardService;
    private final LiveProbeService liveProbeService;
    private final com.swaniki.dashboard.collector.AwsSshCollectorService awsSshCollectorService;
    private final com.swaniki.dashboard.collector.RenderCollectorService renderCollectorService;
    private final com.swaniki.dashboard.collector.VercelCollectorService vercelCollectorService;
    private final com.swaniki.dashboard.collector.CloudflareCollectorService cloudflareCollectorService;
    private final ServiceLogService serviceLogService;

    @Value("${swaniki.agent.api-key:dev-agent-key}")
    private String expectedAgentKey;

    @Value("${swaniki.providers.aws.enabled:false}")
    private boolean awsEnabled;

    @Value("${swaniki.providers.render.api-key:}")
    private String renderApiKey;

    @Value("${swaniki.providers.vercel.token:}")
    private String vercelToken;

    @Value("${swaniki.providers.cloudflare.api-token:}")
    private String cloudflareToken;

    public DashboardController(
            DashboardService dashboardService,
            LiveProbeService liveProbeService,
            com.swaniki.dashboard.collector.AwsSshCollectorService awsSshCollectorService,
            com.swaniki.dashboard.collector.RenderCollectorService renderCollectorService,
            com.swaniki.dashboard.collector.VercelCollectorService vercelCollectorService,
            com.swaniki.dashboard.collector.CloudflareCollectorService cloudflareCollectorService,
            ServiceLogService serviceLogService
    ) {
        this.dashboardService = dashboardService;
        this.liveProbeService = liveProbeService;
        this.awsSshCollectorService = awsSshCollectorService;
        this.renderCollectorService = renderCollectorService;
        this.vercelCollectorService = vercelCollectorService;
        this.cloudflareCollectorService = cloudflareCollectorService;
        this.serviceLogService = serviceLogService;
    }

    @GetMapping("/health")
    public Map<String, Object> getHealth() {
        return Map.of("ok", true, "message", "hello ankit");
    }

    @GetMapping("/overview")
    public OverviewResponse getOverview() {
        return dashboardService.getOverview();
    }

    @PostMapping("/sync")
    public OverviewResponse triggerLiveSync() {
        liveProbeService.probeAllServices();
        awsSshCollectorService.collect();
        renderCollectorService.collect();
        vercelCollectorService.collect();
        cloudflareCollectorService.collect();
        return dashboardService.getOverview();
    }

    @GetMapping("/providers/status")
    public Map<String, Object> getProviderStatus() {
        boolean renderConnected = renderApiKey != null && !renderApiKey.isBlank();
        boolean vercelConnected = vercelToken != null && !vercelToken.isBlank();
        boolean cloudflareConnected = cloudflareToken != null && !cloudflareToken.isBlank();
        return Map.of(
                "aws", Map.of("connected", awsEnabled, "mode", awsEnabled ? "CloudWatch API" : "Live Probe + EC2 Agent"),
                "render", Map.of("connected", renderConnected, "mode", renderConnected ? "Render API" : "Live Probe (Needs RENDER_API_KEY)"),
                "vercel", Map.of("connected", vercelConnected, "mode", vercelConnected ? "Vercel API" : "Live Probe (Needs VERCEL_TOKEN)"),
                "cloudflare", Map.of("connected", cloudflareConnected, "mode", cloudflareConnected ? "Cloudflare GraphQL Analytics" : "Needs CLOUDFLARE_API_TOKEN")
        );
    }

    @GetMapping("/projects/{projectId}/logs")
    public List<ServiceLogDto> getProjectLogs(
            @PathVariable Long projectId,
            @RequestParam(required = false) Long serviceId,
            @RequestParam(required = false) String level,
            @RequestParam(defaultValue = "100") int limit
    ) {
        return serviceLogService.getProjectLogs(projectId, serviceId, level, limit);
    }

    @GetMapping("/logs")
    public List<ServiceLogDto> getRecentLogs(@RequestParam(defaultValue = "100") int limit) {
        return serviceLogService.getRecentLogs(limit);
    }

    @PostMapping("/agent/ingest")
    public ResponseEntity<Map<String, Object>> ingestAgentMetrics(
            @RequestHeader(value = "X-Swaniki-Agent-Key", required = false) String agentKey,
            @Valid @RequestBody AgentIngestRequest request
    ) {
        if (agentKey == null || !agentKey.equals(expectedAgentKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid agent key"));
        }
        int updated = dashboardService.ingestAgentMetrics(request);
        return ResponseEntity.ok(Map.of("updatedServices", updated));
    }
}
