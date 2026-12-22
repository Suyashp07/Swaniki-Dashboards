package com.swaniki.dashboard;

import com.swaniki.dashboard.controller.DashboardController;
import com.swaniki.dashboard.dto.AgentIngestRequest;
import com.swaniki.dashboard.dto.OverviewResponse;
import com.swaniki.dashboard.dto.ServiceLogDto;
import com.swaniki.dashboard.entity.DomainAnalyticsEntity;
import com.swaniki.dashboard.entity.ServiceLogEntity;
import com.swaniki.dashboard.repository.DomainAnalyticsRepository;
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

	@Autowired
	private DomainAnalyticsRepository domainAnalyticsRepository;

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

	@Test
	void cloudflareDomainAnalyticsAreMappedToProjectOverview() {
		OverviewResponse overview = dashboardController.getOverview();
		Long attendanceProjectId = overview.projects().get(0).id();

		DomainAnalyticsEntity da = new DomainAnalyticsEntity();
		da.setProjectId(attendanceProjectId);
		da.setDomain("swaniki.com");
		da.setZoneId("zone-123");
		da.setPlanName("Free Website");
		da.setZoneStatus("active");
		da.setSslMode("full");
		da.setVisitorsToday(42);
		da.setVisitors7d(280);
		da.setPageViewsToday(110);
		da.setPageViews7d(740);
		da.setRequestsToday(500);
		da.setRequests7d(3200);
		da.setCachedRequests7d(2400);
		da.setBandwidthBytes7d(104857600L);
		da.setCachedBytes7d(83886080L);
		da.setThreats7d(3);
		da.setStatus2xx7d(3100);
		da.setStatus3xx7d(50);
		da.setStatus4xx7d(48);
		da.setStatus5xx7d(2);
		da.setDailyPointsJson("[{\"date\":\"2026-12-22\",\"visitors\":42,\"pageViews\":110,\"requests\":500,\"cachedRequests\":380,\"bytes\":10485760,\"threats\":0}]");
		da.setTopCountriesJson("[{\"country\":\"IN\",\"requests\":2900,\"bytes\":95000000,\"threats\":1}]");
		da.setLastSyncedAt(Instant.now());
		domainAnalyticsRepository.save(da);

		OverviewResponse updated = dashboardController.getOverview();
		var analyticsList = updated.projects().get(0).domainAnalytics();
		assertEquals(1, analyticsList.size());
		assertEquals("swaniki.com", analyticsList.get(0).domain());
		assertEquals(280, analyticsList.get(0).visitors7d());
		assertEquals(75.0, analyticsList.get(0).cacheHitRatePercent());
		assertEquals(1, analyticsList.get(0).dailyPoints().size());
		assertEquals("IN", analyticsList.get(0).topCountries().get(0).country());
	}
}
