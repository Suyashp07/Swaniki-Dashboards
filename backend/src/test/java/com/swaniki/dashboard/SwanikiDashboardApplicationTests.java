package com.swaniki.dashboard;

import com.swaniki.dashboard.controller.DashboardController;
import com.swaniki.dashboard.dto.OverviewResponse;
import com.swaniki.dashboard.dto.ServiceLogDto;
import com.swaniki.dashboard.service.ServiceLogService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class SwanikiDashboardApplicationTests {

	@Autowired
	private DashboardController dashboardController;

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
}
