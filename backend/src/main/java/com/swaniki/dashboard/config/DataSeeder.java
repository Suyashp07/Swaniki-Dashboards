package com.swaniki.dashboard.config;

import com.swaniki.dashboard.collector.AwsSshCollectorService;
import com.swaniki.dashboard.collector.CloudflareCollectorService;
import com.swaniki.dashboard.collector.LiveProbeService;
import com.swaniki.dashboard.collector.RenderCollectorService;
import com.swaniki.dashboard.collector.VercelCollectorService;
import com.swaniki.dashboard.entity.PlanQuotaEntity;
import com.swaniki.dashboard.entity.ProjectEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
import com.swaniki.dashboard.repository.ProjectRepository;
import com.swaniki.dashboard.repository.ServiceResourceRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.concurrent.CompletableFuture;

@Component
public class DataSeeder implements CommandLineRunner {

    private final ProjectRepository projectRepository;
    private final ServiceResourceRepository serviceResourceRepository;
    private final PlanQuotaRepository planQuotaRepository;
    private final LiveProbeService liveProbeService;
    private final AwsSshCollectorService awsSshCollectorService;
    private final RenderCollectorService renderCollectorService;
    private final VercelCollectorService vercelCollectorService;
    private final CloudflareCollectorService cloudflareCollectorService;

    public DataSeeder(
            ProjectRepository projectRepository,
            ServiceResourceRepository serviceResourceRepository,
            PlanQuotaRepository planQuotaRepository,
            LiveProbeService liveProbeService,
            AwsSshCollectorService awsSshCollectorService,
            RenderCollectorService renderCollectorService,
            VercelCollectorService vercelCollectorService,
            CloudflareCollectorService cloudflareCollectorService
    ) {
        this.projectRepository = projectRepository;
        this.serviceResourceRepository = serviceResourceRepository;
        this.planQuotaRepository = planQuotaRepository;
        this.liveProbeService = liveProbeService;
        this.awsSshCollectorService = awsSshCollectorService;
        this.renderCollectorService = renderCollectorService;
        this.vercelCollectorService = vercelCollectorService;
        this.cloudflareCollectorService = cloudflareCollectorService;
    }

    @PostConstruct
    @Transactional
    public void seedBeforeServerStarts() {
        if (projectRepository.count() == 0) {
            seedRealRegistry();
        }
    }

    @Override
    public void run(String... args) {
        migrateLegacyEndpoints();
        CompletableFuture.runAsync(() -> {
            liveProbeService.probeAllServices();
            awsSshCollectorService.collect();
            renderCollectorService.collect();
            vercelCollectorService.collect();
            cloudflareCollectorService.collect();
        });
    }

    private void migrateLegacyEndpoints() {
        List<ServiceResourceEntity> toUpdate = new java.util.ArrayList<>();
        for (ServiceResourceEntity s : serviceResourceRepository.findAll()) {
            String url = s.getEndpointUrl();
            if (url == null) continue;
            if (url.startsWith("https://yash-honda-enquiry-crm.onrender.com")) {
                s.setEndpointUrl("https://yash-honda-enquiry-crm-cdic.onrender.com/api/health");
                toUpdate.add(s);
            } else if (url.startsWith("https://yash-honda-whatsapp-bridge.onrender.com")
                    || url.startsWith("https://yash-honda-attendance-dashboard-new.onrender.com")) {
                s.setEndpointUrl("https://attendance-dashboard-whatsapp-bridge.onrender.com/health");
                toUpdate.add(s);
            }
        }
        if (!toUpdate.isEmpty()) {
            serviceResourceRepository.saveAll(toUpdate);
        }

        // Remove Vacancy Hiring Tracker project and mini-online-store-api / empty render-workspace
        projectRepository.findBySlug("yash-honda-hiring-tracker")
                .ifPresent(projectRepository::delete);

        projectRepository.findBySlug("render-workspace").ifPresent(renderProject -> {
            boolean removed = renderProject.getServices().removeIf(s ->
                    s.getName().toLowerCase().contains("mini-online-store")
                            || (s.getEndpointUrl() != null && s.getEndpointUrl().toLowerCase().contains("mini-online-store"))
                            || s.getName().equalsIgnoreCase("Yash-Honda-Attendance-Dashboard-New"));
            if (renderProject.getServices().isEmpty()) {
                projectRepository.delete(renderProject);
            } else if (removed) {
                projectRepository.save(renderProject);
            }
        });

        // Ensure Vibe by Swaniki exists in already-seeded databases
        if (projectRepository.findBySlug("vibe-by-swaniki").isEmpty()) {
            projectRepository.save(buildVibeProject());
        }

        // Ensure Yash Honda Website exists in already-seeded databases
        if (projectRepository.findBySlug("yash-honda-website").isEmpty()) {
            projectRepository.save(buildYashHondaWebsiteProject());
        }

        // Ensure Enquiry CRM frontend exists in already-seeded databases
        projectRepository.findBySlug("yash-honda-enquiry-crm").ifPresent(crm -> {
            boolean hasFrontend = crm.getServices().stream()
                    .anyMatch(s -> s.getEndpointUrl() != null
                            && s.getEndpointUrl().contains("yash-honda-enquiry-crm-frontend.vercel.app"));
            if (!hasFrontend) {
                ServiceResourceEntity crmFrontend = createService(
                        crm, "Enquiry CRM Web App", "Frontend", "Vercel",
                        "Mumbai (bom1)", "https://yash-honda-enquiry-crm-frontend.vercel.app/",
                        "Vercel Hobby", null, null, 100.0
                );
                serviceResourceRepository.save(crmFrontend);
            }
        });
    }

    private void seedRealRegistry() {
        // 1. Yash Honda Attendance Dashboard (real endpoints discovered in repo)
        ProjectEntity attendance = new ProjectEntity();
        attendance.setSlug("yash-honda-attendance");
        attendance.setName("Yash Honda Attendance Dashboard");
        attendance.setDescription("Attendance intelligence, biometric audit, and WhatsApp alert suite.");
        attendance.setEnvironment("Production");
        attendance.setStatus("UNKNOWN");

        ServiceResourceEntity attFrontend = createService(
                attendance, "Attendance Web App", "Frontend", "Vercel",
                "Global Edge (Cloudflare DNS: swaniki.com)", "https://yhhpams.swaniki.com",
                "Vercel Hobby", null, null, 100.0
        );
        ServiceResourceEntity attBackend = createService(
                attendance, "Attendance API & PostgreSQL", "Backend", "AWS",
                "EC2 15.206.246.11 (ap-south-1)", "https://15.206.246.11/api/health",
                "AWS EC2", null, null, null
        );
        ServiceResourceEntity attBridge = createService(
                attendance, "yash-honda-whatsapp-bridge", "Bridge", "Render",
                "Singapore", "https://attendance-dashboard-whatsapp-bridge.onrender.com/health",
                "Render Free (512 MB)", 512.0, null, 100.0
        );
        attendance.setServices(List.of(attFrontend, attBackend, attBridge));

        // 2. Yash Honda Enquiry CRM
        ProjectEntity crm = new ProjectEntity();
        crm.setSlug("yash-honda-enquiry-crm");
        crm.setName("Yash Honda Enquiry CRM");
        crm.setDescription("Customer enquiry pipeline and follow-up CRM.");
        crm.setEnvironment("Production");
        crm.setStatus("UNKNOWN");

        ServiceResourceEntity crmFrontend = createService(
                crm, "Enquiry CRM Web App", "Frontend", "Vercel",
                "Mumbai (bom1)", "https://yash-honda-enquiry-crm-frontend.vercel.app/",
                "Vercel Hobby", null, null, 100.0
        );
        ServiceResourceEntity crmBackend = createService(
                crm, "yash-honda-backend (Node + Prisma)", "Backend", "Render",
                "Singapore", "https://yash-honda-enquiry-crm-cdic.onrender.com/api/health",
                "Render Free (512 MB)", 512.0, null, 100.0
        );
        crm.setServices(List.of(crmFrontend, crmBackend));

        projectRepository.saveAll(List.of(attendance, crm, buildVibeProject(), buildYashHondaWebsiteProject()));

        // Purchased Plan Registry (no fake usage numbers — populated only by real API/Agent)
        PlanQuotaEntity awsPlan = new PlanQuotaEntity();
        awsPlan.setProvider("AWS");
        awsPlan.setAccountLabel("EC2 15.206.246.11 (ap-south-1)");
        awsPlan.setPlanName("AWS EC2 + EBS");
        awsPlan.setTelemetryConnected(false);
        awsPlan.setResetDayOfMonth(1);

        PlanQuotaEntity renderPlan = new PlanQuotaEntity();
        renderPlan.setProvider("Render");
        renderPlan.setAccountLabel("Render Singapore Workspace");
        renderPlan.setPlanName("2x Free Web Services");
        renderPlan.setTelemetryConnected(false);
        renderPlan.setResetDayOfMonth(1);
        renderPlan.setRamLimitMb(1024.0);
        renderPlan.setBandwidthLimitGb(100.0);
        renderPlan.setBuildMinutesLimit(500);

        PlanQuotaEntity vercelPlan = new PlanQuotaEntity();
        vercelPlan.setProvider("Vercel");
        vercelPlan.setAccountLabel("Vercel Hobby");
        vercelPlan.setPlanName("Vercel Hobby Tier");
        vercelPlan.setTelemetryConnected(false);
        vercelPlan.setResetDayOfMonth(1);
        vercelPlan.setBandwidthLimitGb(100.0);
        vercelPlan.setBuildMinutesLimit(6000);

        planQuotaRepository.saveAll(List.of(awsPlan, renderPlan, vercelPlan));
    }

    private ProjectEntity buildYashHondaWebsiteProject() {
        ProjectEntity website = new ProjectEntity();
        website.setSlug("yash-honda-website");
        website.setName("Yash Honda Website");
        website.setDescription("Official Yash Honda dealership website hosted on Cloudflare.");
        website.setEnvironment("Production");
        website.setStatus("UNKNOWN");

        ServiceResourceEntity siteApp = createService(
                website, "Yash Honda Website", "Frontend", "Cloudflare",
                "Cloudflare Edge (yashhonda.com)", "https://yashhonda.com/",
                "Cloudflare Free", null, null, null
        );
        website.setServices(List.of(siteApp));
        return website;
    }

    private ProjectEntity buildVibeProject() {
        ProjectEntity vibe = new ProjectEntity();
        vibe.setSlug("vibe-by-swaniki");
        vibe.setName("Vibe by Swaniki");
        vibe.setDescription("Whitelabel event network and discovery platform.");
        vibe.setEnvironment("Production");
        vibe.setStatus("UNKNOWN");

        ServiceResourceEntity vibeApp = createService(
                vibe, "Vibe Web App (Next.js)", "Frontend", "Vercel",
                "Mumbai (bom1) • Cloudflare DNS: swaniki.com", "https://vibe.swaniki.com/",
                "Vercel Hobby", null, null, 100.0
        );
        vibe.setServices(List.of(vibeApp));
        return vibe;
    }

    private ServiceResourceEntity createService(
            ProjectEntity project, String name, String role, String provider,
            String hostLocation, String endpointUrl, String planName,
            Double ramLimitMb, Double diskLimitGb, Double bandwidthLimitGb
    ) {
        ServiceResourceEntity s = new ServiceResourceEntity();
        s.setProject(project);
        s.setName(name);
        s.setRole(role);
        s.setProvider(provider);
        s.setHostLocation(hostLocation);
        s.setEndpointUrl(endpointUrl);
        s.setPlanName(planName);
        s.setStatus("UNKNOWN");
        s.setTelemetrySource("UNCONNECTED");
        s.setRamLimitMb(ramLimitMb);
        s.setDiskLimitGb(diskLimitGb);
        s.setBandwidthLimitGb(bandwidthLimitGb);
        return s;
    }
}
