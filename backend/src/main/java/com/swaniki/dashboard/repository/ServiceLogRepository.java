package com.swaniki.dashboard.repository;

import com.swaniki.dashboard.entity.ServiceLogEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ServiceLogRepository extends JpaRepository<ServiceLogEntity, Long> {
    List<ServiceLogEntity> findTop200ByProjectIdOrderByCreatedAtDescIdDesc(Long projectId);
    List<ServiceLogEntity> findTop200ByOrderByCreatedAtDescIdDesc();
}
