package com.swaniki.dashboard.repository;

import com.swaniki.dashboard.entity.ProjectEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<ProjectEntity, Long> {
    Optional<ProjectEntity> findBySlug(String slug);
}
