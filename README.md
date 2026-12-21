# Swaniki Dashboard

Unified internal infrastructure & plan-quota analytics platform for **Yash Honda** projects across **AWS**, **Render**, and **Vercel**.

## Tech Stack
- **Frontend:** React 18 + Vite + TypeScript + Tailwind CSS (`frontend/`)
- **Backend:** Spring Boot 3.4 + Java 17 + Maven Wrapper (`backend/`)
- **Database:** H2 (local dev out-of-the-box) / PostgreSQL + Flyway (production)
- **Server Agent:** Lightweight bash agent for AWS EC2 OS-level RAM & Disk metrics (`agent/`)

## Quick Start

### 1. Backend (Spring Boot)
```bash
cd backend
./mvnw spring-boot:run
```
Runs on `http://localhost:8080` (with seeded Yash Honda projects, plans, and live-style telemetry snapshots).

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Runs on `http://localhost:5173` and proxies `/api/*` to `http://localhost:8080`.

## Documentation
- [Project Specification & File Structure](docs/PROJECT_SPEC.md)
- [EC2 Agent Setup](agent/README.md)
