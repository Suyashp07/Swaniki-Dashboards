package com.swaniki.dashboard.collector;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class MetricSyncScheduler {

    private static final Logger log = LoggerFactory.getLogger(MetricSyncScheduler.class);

    @Value("${swaniki.providers.aws.enabled:false}")
    private boolean awsEnabled;

    @Value("${swaniki.providers.render.enabled:false}")
    private boolean renderEnabled;

    @Value("${swaniki.providers.vercel.enabled:false}")
    private boolean vercelEnabled;

    @Scheduled(fixedDelayString = "120000", initialDelayString = "15000")
    public void syncProviders() {
        log.debug("Scheduled provider sync tick [aws={}, render={}, vercel={}]",
                awsEnabled, renderEnabled, vercelEnabled);
    }
}
