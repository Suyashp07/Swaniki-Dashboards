package com.swaniki.dashboard.collector;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class MetricSyncScheduler {

    private static final Logger log = LoggerFactory.getLogger(MetricSyncScheduler.class);
    private final LiveProbeService liveProbeService;
    private final AwsSshCollectorService awsSshCollectorService;

    public MetricSyncScheduler(LiveProbeService liveProbeService, AwsSshCollectorService awsSshCollectorService) {
        this.liveProbeService = liveProbeService;
        this.awsSshCollectorService = awsSshCollectorService;
    }

    @Scheduled(fixedDelayString = "60000", initialDelayString = "5000")
    public void syncProviders() {
        int probed = liveProbeService.probeAllServices();
        boolean sshOk = awsSshCollectorService.collect();
        log.debug("Sync complete [probed={}, awsSsh={}]", probed, sshOk);
    }
}
