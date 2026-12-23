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

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.TimeUnit;

@Service
public class AwsSshCollectorService {

    private static final Logger log = LoggerFactory.getLogger(AwsSshCollectorService.class);

    @Value("${swaniki.aws.ssh.enabled:true}")
    private boolean enabled;

    @Value("${swaniki.aws.ssh.host:15.206.246.11}")
    private String host;

    @Value("${swaniki.aws.ssh.user:ubuntu}")
    private String user;

    @Value("${swaniki.aws.ssh.key-path:}")
    private String keyPath;

    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final ServiceLogService serviceLogService;

    public AwsSshCollectorService(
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
        if (!enabled || keyPath == null || keyPath.isBlank() || !Files.exists(Path.of(keyPath))) {
            return false;
        }

        try {
            ProcessBuilder pb = new ProcessBuilder(
                    "ssh", "-i", keyPath,
                    "-o", "BatchMode=yes",
                    "-o", "ConnectTimeout=5",
                    "-o", "StrictHostKeyChecking=no",
                    user + "@" + host,
                    "free -m && df -BG /"
            );
            pb.redirectErrorStream(true);
            Process process = pb.start();

            StringBuilder output = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    output.append(line).append("\n");
                }
            }

            boolean finished = process.waitFor(10, TimeUnit.SECONDS);
            if (!finished || process.exitValue() != 0) {
                log.debug("SSH metrics check failed for {}: {}", host, output);
                return false;
            }

            Double ramTotalMb = null;
            Double ramUsedMb = null;
            Double diskTotalGb = null;
            Double diskUsedGb = null;

            for (String line : output.toString().split("\n")) {
                String trimmed = line.trim();
                if (trimmed.startsWith("Mem:")) {
                    String[] parts = trimmed.split("\\s+");
                    if (parts.length >= 3) {
                        ramTotalMb = Double.parseDouble(parts[1]);
                        ramUsedMb = Double.parseDouble(parts[2]);
                    }
                } else if (trimmed.startsWith("/dev/") && trimmed.endsWith("/")) {
                    String[] parts = trimmed.split("\\s+");
                    if (parts.length >= 3) {
                        diskTotalGb = Double.parseDouble(parts[1].replace("G", ""));
                        diskUsedGb = Double.parseDouble(parts[2].replace("G", ""));
                    }
                }
            }

            if (ramUsedMb == null || diskUsedGb == null) {
                return false;
            }

            List<ServiceResourceEntity> matching = serviceResourceRepository
                    .findByHostLocationContainingIgnoreCase(host);
            List<ServiceLogEntity> logs = new java.util.ArrayList<>();
            for (ServiceResourceEntity service : matching) {
                service.setRamUsedMb(ramUsedMb);
                service.setRamLimitMb(ramTotalMb);
                service.setDiskUsedGb(diskUsedGb);
                service.setDiskLimitGb(diskTotalGb);
                service.setTelemetrySource("AWS_SSH_KEY");
                service.setLastSyncedAt(Instant.now());
                if (service.getProject() != null) {
                    logs.add(ServiceLogService.buildEntry(
                            service.getProject().getId(),
                            service.getId(),
                            service.getName(),
                            service.getProvider(),
                            "AWS_SSH_KEY",
                            "INFO",
                            null,
                            null,
                            String.format("Server check (%s): Using %.0f of %.0f MB memory and %.0f of %.0f GB storage.",
                                    host, ramUsedMb, ramTotalMb, diskUsedGb, diskTotalGb)
                    ));
                }
            }
            serviceResourceRepository.saveAll(matching);
            serviceLogService.recordAll(logs);

            final Double finalRamUsed = ramUsedMb;
            final Double finalRamTotal = ramTotalMb;
            final Double finalDiskUsed = diskUsedGb;
            final Double finalDiskTotal = diskTotalGb;

            planQuotaRepository.findAll().stream()
                    .filter(q -> "AWS".equalsIgnoreCase(q.getProvider()))
                    .forEach(q -> {
                        q.setTelemetryConnected(true);
                        q.setRamUsedMb(finalRamUsed);
                        q.setRamLimitMb(finalRamTotal);
                        q.setDiskUsedGb(finalDiskUsed);
                        q.setDiskLimitGb(finalDiskTotal);
                        planQuotaRepository.save(q);
                    });

            log.info("Collected real AWS Lightsail metrics from {}: RAM {}/{} MB, Disk {}/{} GB",
                    host, ramUsedMb, ramTotalMb, diskUsedGb, diskTotalGb);
            return true;
        } catch (Exception e) {
            log.debug("Failed to collect SSH metrics from {}: {}", host, e.getMessage());
            return false;
        }
    }
}
