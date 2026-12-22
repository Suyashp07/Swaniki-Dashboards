package com.swaniki.dashboard.repository;

import com.swaniki.dashboard.entity.DomainAnalyticsEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DomainAnalyticsRepository extends JpaRepository<DomainAnalyticsEntity, Long> {
    Optional<DomainAnalyticsEntity> findByProjectIdAndDomain(Long projectId, String domain);
    List<DomainAnalyticsEntity> findByProjectId(Long projectId);
}
