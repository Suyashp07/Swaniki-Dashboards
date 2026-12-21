package com.swaniki.dashboard.config;

import com.swaniki.dashboard.entity.PlanQuotaEntity;
import com.swaniki.dashboard.entity.ProjectEntity;
import com.swaniki.dashboard.entity.ServiceResourceEntity;
import com.swaniki.dashboard.repository.PlanQuotaRepository;
import com.swaniki.dashboard.repository.ProjectRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;

@Component
public class DataSeeder implements CommandLineRunner {

    private final ProjectRepository projectRepository;
    private final PlanQuotaRepository planQuotaRepository;

    public DataSeeder(ProjectRepository projectRepository, PlanQuotaRepository planQuotaRepository) {
        this.projectRepository = projectRepository;
        this.planQuotaRepository = planQuotaRepository;
    }

    @Override
    public void run(String... args) {
        if (projectRepository.count() > 0) {
            return;
        }

        Instant now = Instant.now();

        // 1. Yash Honda Attendance Dashboard
        ProjectEntity attendance = new ProjectEntity();
        attendance.setSlug("yash-honda-attendance");
        attendance.setName("Yash Honda Attendance Dashboard");
        attendance.setDescription("Enterprise attendance intelligence, biometric audit, and WhatsApp alert suite.");
        attendance.setEnvironment("Production");
        attendance.setStatus("HEALTHY");

        ServiceResourceEntity attFrontend = createService(
                attendance, "Attendance Web App (React + Vite)", "Frontend", "Vercel",
                "Global Edge (bom1)", "Vercel Hobby", "HEALTHY",
                0, 0, 0.4, 1.0, 2.0, 14.2, 100.0, 0.0, 0.0, now
        );
        ServiceResourceEntity attBackend = createService(
                attendance, "Attendance API & PostgreSQL", "Backend", "AWS",
                "EC2 15.206.246.11 (ap-south-1)", "AWS EC2 t3.small", "WARNING",
                1640, 2048, 22.8, 30.0, 38.5, 18.4, 100.0, 18.5, 25.0, now
        );
        ServiceResourceEntity attBridge = createService(
                attendance, "yash-honda-whatsapp-bridge", "Bridge", "Render",
                "Singapore", "Render Free (512 MB)", "WARNING",
                432, 512, 0.6, 1.0, 24.0, 4.1, 100.0, 0.0, 0.0, now
        );
        attendance.setServices(List.of(attFrontend, attBackend, attBridge));

        // 2. Yash Honda Enquiry CRM
        ProjectEntity crm = new ProjectEntity();
        crm.setSlug("yash-honda-enquiry-crm");
        crm.setName("Yash Honda Enquiry CRM");
        crm.setDescription("Customer enquiry pipeline, follow-up tracking, and WhatsApp notifications.");
        crm.setEnvironment("Production");
        crm.setStatus("HEALTHY");

        ServiceResourceEntity crmFrontend = createService(
                crm, "Enquiry CRM Web (Flutter)", "Frontend", "Vercel",
                "Global Edge", "Vercel Hobby", "HEALTHY",
                0, 0, 0.3, 1.0, 1.0, 9.8, 100.0, 0.0, 0.0, now
        );
        ServiceResourceEntity crmBackend = createService(
                crm, "yash-honda-backend (Node + Prisma)", "Backend", "Render",
                "Singapore", "Render Free (512 MB)", "HEALTHY",
                318, 512, 0.5, 1.0, 19.2, 6.2, 100.0, 0.0, 0.0, now
        );
        crm.setServices(List.of(crmFrontend, crmBackend));

        // 3. Yash Honda Vacancy Hiring Tracker
        ProjectEntity hiring = new ProjectEntity();
        hiring.setSlug("yash-honda-hiring-tracker");
        hiring.setName("Yash Honda Vacancy Hiring Tracker");
        hiring.setDescription("Recruitment pipeline and candidate tracking portal.");
        hiring.setEnvironment("Production");
        hiring.setStatus("HEALTHY");

        ServiceResourceEntity hiringApp = createService(
                hiring, "Hiring Tracker (Next.js)", "Frontend", "Vercel",
                "Mumbai (bom1)", "Vercel Hobby", "HEALTHY",
                120, 1024, 0.2, 1.0, 4.5, 3.1, 100.0, 0.0, 0.0, now
        );
        hiring.setServices(List.of(hiringApp));

        projectRepository.saveAll(List.of(attendance, crm, hiring));

        // Seed Provider Plan Quotas
        PlanQuotaEntity awsPlan = new PlanQuotaEntity();
        awsPlan.setProvider("AWS");
        awsPlan.setAccountLabel("Yash Honda Production (ap-south-1)");
        awsPlan.setPlanName("EC2 t3.small + EBS 30GB");
        awsPlan.setResetDayOfMonth(1);
        awsPlan.setRamUsedMb(1640);
        awsPlan.setRamLimitMb(2048);
        awsPlan.setDiskUsedGb(22.8);
        awsPlan.setDiskLimitGb(30.0);
        awsPlan.setBandwidthUsedGb(18.4);
        awsPlan.setBandwidthLimitGb(100.0);
        awsPlan.setBuildMinutesUsed(0);
        awsPlan.setBuildMinutesLimit(0);
        awsPlan.setMonthlyCostUsd(18.50);
        awsPlan.setMonthlyBudgetUsd(25.00);

        PlanQuotaEntity renderPlan = new PlanQuotaEntity();
        renderPlan.setProvider("Render");
        renderPlan.setAccountLabel("Swaniki Render Workspace (Singapore)");
        renderPlan.setPlanName("Free Web Services (2x 512MB)");
        renderPlan.setResetDayOfMonth(1);
        renderPlan.setRamUsedMb(750);
        renderPlan.setRamLimitMb(1024);
        renderPlan.setDiskUsedGb(1.1);
        renderPlan.setDiskLimitGb(2.0);
        renderPlan.setBandwidthUsedGb(10.3);
        renderPlan.setBandwidthLimitGb(100.0);
        renderPlan.setBuildMinutesUsed(180);
        renderPlan.setBuildMinutesLimit(500);
        renderPlan.setMonthlyCostUsd(0.0);
        renderPlan.setMonthlyBudgetUsd(14.0);

        PlanQuotaEntity vercelPlan = new PlanQuotaEntity();
        vercelPlan.setProvider("Vercel");
        vercelPlan.setAccountLabel("pandeysuyash100 (Hobby)");
        vercelPlan.setPlanName("Vercel Hobby Tier");
        vercelPlan.setResetDayOfMonth(1);
        vercelPlan.setRamUsedMb(120);
        vercelPlan.setRamLimitMb(1024);
        vercelPlan.setDiskUsedGb(0.9);
        vercelPlan.setDiskLimitGb(3.0);
        vercelPlan.setBandwidthUsedGb(27.1);
        vercelPlan.setBandwidthLimitGb(100.0);
        vercelPlan.setBuildMinutesUsed(210);
        vercelPlan.setBuildMinutesLimit(6000);
        vercelPlan.setMonthlyCostUsd(0.0);
        vercelPlan.setMonthlyBudgetUsd(20.0);

        planQuotaRepository.saveAll(List.of(awsPlan, renderPlan, vercelPlan));
    }

    private ServiceResourceEntity createService(
            ProjectEntity project, String name, String role, String provider,
            String hostOrRegion, String planName, String status,
            double ramUsedMb, double ramLimitMb, double diskUsedGb, double diskLimitGb,
            double cpuPercent, double bandwidthUsedGb, double bandwidthLimitGb,
            double monthlySpendUsd, double monthlyBudgetUsd, Instant syncedAt
    ) {
        ServiceResourceEntity s = new ServiceResourceEntity();
        s.setProject(project);
        s.setName(name);
        s.setRole(role);
        s.setProvider(provider);
        s.setHostLocation(hostOrRegion);
        s.setPlanName(planName);
        s.setStatus(status);
        s.setRamUsedMb(ramUsedMb);
        s.setRamLimitMb(ramLimitMb);
        s.setDiskUsedGb(diskUsedGb);
        s.setDiskLimitGb(diskLimitGb);
        s.setCpuPercent(cpuPercent);
        s.setBandwidthUsedGb(bandwidthUsedGb);
        s.setBandwidthLimitGb(bandwidthLimitGb);
        s.setMonthlySpendUsd(monthlySpendUsd);
        s.setMonthlyBudgetUsd(monthlyBudgetUsd);
        s.setLastSyncedAt(syncedAt);
        return s;
    }
}
