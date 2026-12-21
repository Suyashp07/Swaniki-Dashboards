# Swaniki Dashboard — Living Project Specification & Architecture

> **Status:** Active Development (Phase 1 & 2 Scaffolded)  
> **Stack:** React (Vite + TypeScript + Tailwind CSS) + Spring Boot 3 (Java 17) + PostgreSQL / H2

---

## 1. Aim & Need
Swaniki Dashboard provides a single, plain-English internal control center to monitor **RAM, CPU, disk space, bandwidth, and purchased-plan quotas (Used vs. Remaining)** across all internal projects—eliminating the complexity of switching between AWS, Render, and Vercel consoles.

---

## 2. Monitored Projects & Deployment Footprint

| Project | Component | Provider | Config / Host |
| :--- | :--- | :--- | :--- |
| **Yash Honda Attendance Dashboard** | Frontend (React + Vite) | Vercel | Proxies `/api/*` to `15.206.246.11` |
| **Yash Honda Attendance Dashboard** | Backend API & PostgreSQL | AWS EC2 | `15.206.246.11` (Mumbai `ap-south-1`) |
| **Yash Honda Attendance Dashboard** | WhatsApp Bridge | Render | `yash-honda-whatsapp-bridge` (`free`, Singapore) |
| **Yash Honda Enquiry CRM** | Frontend (Flutter Web) | Vercel | Static build (`frontend/build/web`) |
| **Yash Honda Enquiry CRM** | Backend API (Node + Prisma) | Render | `yash-honda-backend` (`free`, Singapore) |
| **Yash Honda Vacancy Hiring Tracker** | Full-Stack App (Next.js) | Vercel | Mumbai (`bom1`) region |

---

## 3. Repository File Structure

```text
Swaniki Dashboard/
├── README.md
├── docker-compose.yml                  # PostgreSQL + Adminer for production-like local DB
├── .gitignore
├── docs/
│   └── PROJECT_SPEC.md                 # Living architecture, file structure & changelog
│
├── frontend/                           # React + Vite + TypeScript + Tailwind CSS
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts                  # Proxies /api -> http://localhost:8080
│   ├── vercel.json                     # Production SPA & API rewrite rules
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── vite-env.d.ts               # Vite client env types
│       ├── index.css                   # Ambient dark/glass theme & design tokens
│       ├── api/
│       │   └── dashboardApi.ts         # Typed REST client for Spring Boot API
│       ├── components/
│       │   ├── Sidebar.tsx
│       │   ├── MetricBar.tsx
│       │   ├── RadialGauge.tsx         # SVG radial donut gauges (no numeric clutter)
│       │   ├── LatencySparkline.tsx    # Live HTTP probe latency sparklines
│       │   └── ProjectCard.tsx
│       └── types/
│           └── dashboard.ts            # TypeScript models matching Spring Boot DTOs
│
├── backend/                            # Spring Boot 3.4 + Java 17 + Maven Wrapper
│   ├── pom.xml
│   ├── mvnw / mvnw.cmd
│   ├── Dockerfile
│   └── src/main/
│       ├── resources/
│       │   ├── application.yml         # Dev (H2) & Prod (PostgreSQL) profiles
│       │   └── db/migration/
│       │       └── V1__init_schema.sql # PostgreSQL schema for Flyway
│       └── java/com/swaniki/dashboard/
│           ├── SwanikiDashboardApplication.java
│           ├── config/
│           │   ├── CorsConfig.java
│           │   └── DataSeeder.java     # Seeds Yash Honda projects & plan quotas
│           ├── controller/
│           │   └── DashboardController.java
│           ├── dto/
│           │   ├── OverviewResponse.java
│           │   ├── ProjectDto.java
│           │   ├── ServiceResourceDto.java
│           │   └── PlanQuotaDto.java
│           ├── entity/
│           │   ├── ProjectEntity.java
│           │   ├── ServiceResourceEntity.java
│           │   └── PlanQuotaEntity.java
│           ├── repository/
│           │   ├── ProjectRepository.java
│           │   ├── ServiceResourceRepository.java
│           │   └── PlanQuotaRepository.java
│           ├── service/
│           │   └── DashboardService.java
│           └── collector/
│               ├── LiveProbeService.java   # Real HTTP reachability & latency probing
│               └── MetricSyncScheduler.java
│
└── agent/
    ├── ec2-metrics-agent.sh            # Lightweight OS RAM & Disk reporter for AWS EC2
    └── README.md
```

---

## 4. Changelog
- **2026-12-21:** Removed all dummy/hardcoded metrics; wired real deployed Yash Honda URLs (`yash-honda-attendance-dashboard-new.vercel.app`, `15.206.246.11`, `yash-honda-whatsapp-bridge.onrender.com`, `yash-honda-enquiry-crm.onrender.com`) to `LiveProbeService`; redesigned UI to graphical-only radial gauges, status orbs, and live latency sparklines.
