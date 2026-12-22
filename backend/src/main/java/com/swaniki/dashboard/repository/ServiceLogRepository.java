package com.swaniki.dashboard.repository;

import com.swaniki.dashboard.entity.ServiceLogEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Set;

public interface ServiceLogRepository extends JpaRepository<ServiceLogEntity, Long> {
    List<ServiceLogEntity> findTop200ByProjectIdOrderByCreatedAtDescIdDesc(Long projectId);
    List<ServiceLogEntity> findTop200ByOrderByCreatedAtDescIdDesc();

    @Query("select s.externalId from ServiceLogEntity s where s.externalId in :ids")
    Set<String> findExistingExternalIds(@Param("ids") Collection<String> ids);
}
