package com.swaniki.dashboard;

import com.swaniki.dashboard.controller.DashboardController;
import com.swaniki.dashboard.dto.AgentIngestRequest;
import com.swaniki.dashboard.dto.OverviewResponse;
import com.swaniki.dashboard.dto.ServiceLogDto;
import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.service.DashboardService;
import com.swaniki.dashboard.service.ServiceLogService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class SwanikiDashboardApplicationTests {

	@Autowired
	private DashboardController dashboardController;

	@Autowired
	private DashboardService dashboardService;

	@Autowired
	private ServiceLogService serviceLogService;

	@Test
	void contextLoads() {
	}

	@Test
	void projectLogsAreRecordedAndFilteredByProject() {
		OverviewResponse overview = dashboardController.getOverview();
		assertFalse(overview.projects().isEmpty());

		Long firstProjectId = overview.projects().get(0).id();
		Long firstServiceId = overview.projects().get(0).services().get(0).id();
		String firstServiceName = overview.projects().get(0).services().get(0).name();

		serviceLogService.record(
				firstProjectId,
				firstServiceId,
				firstServiceName,
				"AWS",
				"LIVE_PROBE",
				"INFO",
				200,
				125L,
				"Test probe succeeded"
		);

		List<ServiceLogDto> logs = dashboardController.getProjectLogs(firstProjectId, firstServiceId, "INFO", 50);
		assertFalse(logs.isEmpty());
		assertTrue(logs.stream().anyMatch(l -> "Test probe succeeded".equals(l.message()) && firstProjectId.equals(l.projectId())));
	}

	@Test
	void externalIdLogsDeduplicateAndAgentLogsIngest() {
		OverviewResponse overview = dashboardController.getOverview();
		Long attendanceProjectId = overview.projects().get(0).id();
		Long awsServiceId = overview.projects().get(0).services().stream()
				.filter(s -> "AWS".equalsIgnoreCase(s.provider()))
				.findFirst()
				.orElseThrow()
				.id();

		ServiceLogEntity e1 = ServiceLogService.buildEntry(
				attendanceProjectId, awsServiceId, "Attendance API", "Render",
				"RENDER_APP", "INFO", null, null, "App started",
				Instant.now(), "render-log:dedup-1"
		);
		ServiceLogEntity e2 = ServiceLogService.buildEntry(
				attendanceProjectId, awsServiceId, "Attendance API", "Render",
				"RENDER_APP", "INFO", null, null, "App started",
				Instant.now(), "render-log:dedup-1"
		);
		serviceLogService.recordAll(List.of(e1, e2));

		long countBefore = dashboardController.getProjectLogs(attendanceProjectId, null, null, 200).stream()
				.filter(l -> "App started".equals(l.message()))
				.count();
		assertEquals(1, countBefore);

		int updated = dashboardService.ingestAgentMetrics(new AgentIngestRequest(
				"15.206.246.11",
				500,
				909,
				7,
				38,
				0.2,
				List.of(new AgentIngestRequest.AgentLogEntry("EC2_APP", "ERROR", "Sample DB connection retry", null))
		));
		assertEquals(1, updated);

		List<ServiceLogDto> logs = dashboardController.getProjectLogs(attendanceProjectId, awsServiceId, "ERROR", 50);
		assertTrue(logs.stream().anyMatch(l -> "EC2_APP".equals(l.source()) && l.message().contains("Sample DB connection retry")));
	}
}
