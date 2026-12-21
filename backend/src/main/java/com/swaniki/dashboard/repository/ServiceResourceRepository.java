package com.swaniki.dashboard.repository;

import com.swaniki.dashboard.entity.ServiceResourceEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ServiceResourceRepository extends JpaRepository<ServiceResourceEntity, Long> {
    List<ServiceResourceEntity> findByHostLocationContainingIgnoreCase(String hostFragment);
}
