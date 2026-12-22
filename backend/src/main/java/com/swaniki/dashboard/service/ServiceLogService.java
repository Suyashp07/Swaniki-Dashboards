package com.swaniki.dashboard.service;

import com.swaniki.dashboard.dto.ServiceLogDto;
import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.repository.ServiceLogRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class ServiceLogService {

    private static final int MAX_RETAINED_LOGS = 2500;
    private final ServiceLogRepository serviceLogRepository;

    public ServiceLogService(ServiceLogRepository serviceLogRepository) {
        this.serviceLogRepository = serviceLogRepository;
    }

    public static ServiceLogEntity buildEntry(
            Long projectId,
            Long serviceId,
            String serviceName,
            String provider,
            String source,
            String level,
            Integer httpStatus,
            Long latencyMs,
            String message
    ) {
        return buildEntry(projectId, serviceId, serviceName, provider, source, level, httpStatus, latencyMs, message, Instant.now(), null);
    }

    public static ServiceLogEntity buildEntry(
            Long projectId,
            Long serviceId,
            String serviceName,
            String provider,
            String source,
            String level,
            Integer httpStatus,
            Long latencyMs,
            String message,
            Instant createdAt,
            String externalId
    ) {
        ServiceLogEntity entry = new ServiceLogEntity();
        entry.setProjectId(projectId);
        entry.setServiceId(serviceId);
        entry.setServiceName(serviceName);
        entry.setProvider(provider);
        entry.setSource(source);
        entry.setLevel(level);
        entry.setHttpStatus(httpStatus);
        entry.setLatencyMs(latencyMs);
        entry.setMessage(truncate(message, 1000));
        entry.setCreatedAt(createdAt != null ? createdAt : Instant.now());
        entry.setExternalId((externalId == null || externalId.isBlank()) ? null : truncate(externalId.trim(), 180));
        return entry;
    }

    @Transactional
    public void record(
            Long projectId,
            Long serviceId,
            String serviceName,
            String provider,
            String source,
            String level,
            Integer httpStatus,
            Long latencyMs,
            String message
    ) {
        if (projectId == null) return;
        serviceLogRepository.save(buildEntry(projectId, serviceId, serviceName, provider, source, level, httpStatus, latencyMs, message));
        pruneIfNeeded();
    }

    @Transactional
    public void recordAll(List<ServiceLogEntity> entries) {
        if (entries == null || entries.isEmpty()) return;

        List<String> candidateIds = entries.stream()
                .map(ServiceLogEntity::getExternalId)
                .filter(id -> id != null && !id.isBlank())
                .toList();

        Set<String> existingIds = candidateIds.isEmpty()
                ? Set.of()
                : new HashSet<>(serviceLogRepository.findExistingExternalIds(candidateIds));

        List<ServiceLogEntity> toSave = new ArrayList<>();
        Set<String> seenInBatch = new HashSet<>();
        for (ServiceLogEntity entry : entries) {
            String extId = entry.getExternalId();
            if (extId != null && !extId.isBlank()) {
                if (existingIds.contains(extId) || !seenInBatch.add(extId)) {
                    continue;
                }
            }
            toSave.add(entry);
        }

        if (toSave.isEmpty()) return;
        serviceLogRepository.saveAll(toSave);
        pruneIfNeeded();
    }

    @Transactional(readOnly = true)
    public List<ServiceLogDto> getProjectLogs(Long projectId, Long serviceId, String level, int limit) {
        int clampedLimit = Math.max(1, Math.min(limit, 200));
        return serviceLogRepository.findTop200ByProjectIdOrderByCreatedAtDescIdDesc(projectId).stream()
                .filter(entry -> serviceId == null || serviceId.equals(entry.getServiceId()))
                .filter(entry -> level == null || level.isBlank() || "ALL".equalsIgnoreCase(level)
                        || level.equalsIgnoreCase(entry.getLevel()))
                .limit(clampedLimit)
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ServiceLogDto> getRecentLogs(int limit) {
        int clampedLimit = Math.max(1, Math.min(limit, 200));
        return serviceLogRepository.findTop200ByOrderByCreatedAtDescIdDesc().stream()
                .limit(clampedLimit)
                .map(this::toDto)
                .toList();
    }

    private void pruneIfNeeded() {
        long total = serviceLogRepository.count();
        if (total > MAX_RETAINED_LOGS) {
            int excess = (int) (total - MAX_RETAINED_LOGS);
            List<ServiceLogEntity> oldest = serviceLogRepository
                    .findAll(PageRequest.of(0, excess, Sort.by(Sort.Direction.ASC, "id")))
                    .getContent();
            serviceLogRepository.deleteAllInBatch(oldest);
        }
    }

    private ServiceLogDto toDto(ServiceLogEntity e) {
        return new ServiceLogDto(
                e.getId(),
                e.getProjectId(),
                e.getServiceId(),
                e.getServiceName(),
                e.getProvider(),
                e.getSource(),
                e.getLevel(),
                e.getHttpStatus(),
                e.getLatencyMs(),
                e.getMessage(),
                e.getCreatedAt()
        );
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max - 3) + "...";
    }
}
