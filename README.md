# PulseWatch

![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-Hono-F38020?style=flat-square&logo=cloudflare&logoColor=white)
![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-SQLite-F38020?style=flat-square&logo=sqlite&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-CI%2FCD-2088FF?style=flat-square&logo=github-actions&logoColor=white)

Full-stack API uptime monitoring, latency telemetry, incident management, and public status page platform built on **Cloudflare Workers**, **Hono**, **D1 (SQLite)**, and **React + Vite + Recharts**.

---

## Live Demo

- **Web Dashboard & Public Status Pages:** [https://pulsewatch-chv.pages.dev](https://pulsewatch-chv.pages.dev)
- **API Health Endpoint:** [https://pulsewatch-worker.pulsewatch-yash.workers.dev/api/health](https://pulsewatch-worker.pulsewatch-yash.workers.dev/api/health)

---

## Architecture

```mermaid
flowchart TB
  subgraph RequestFlow["Request Flow (Sync API & SPA)"]
    direction LR
    User["Browser / Client"] --> Pages["Cloudflare Pages (React + Vite)"]
    Pages -->|"HTTPS + Bearer JWT"| Worker["Hono Worker (REST API + CORS)"]
    Worker -->|"Parameterized SQL"| D1[("Cloudflare D1 (SQLite)")]
  end

  subgraph AsyncPipeline["Async Monitoring Pipeline (Scheduled)"]
    direction LR
    Cron["Cron Trigger (*/5 * * * *)"] --> Checker["Checker Service"]
    Checker -->|"5-way Batched Fetch + AbortController"| Targets["Monitored HTTP Endpoints"]
    Targets -->|"Status + Latency"| BatchWrite["Single env.DB.batch() Write"]
    BatchWrite --> D1Async[("Cloudflare D1 (checks + monitors)")]
    BatchWrite --> IncidentEngine["Incident Engine (State Transitions)"]
    IncidentEngine -->|"OPEN / RESOLVED"| Resend["Resend Email API"]
    CleanupCron["Daily Cron (0 0 * * *)"] -->|"Delete checks > 30 days"| D1Async
  end
```

---

## Cloud & Free-Tier Engineering Highlights

- **SSRF Protection ([`ssrf.ts`](apps/worker/src/utils/ssrf.ts)):** Blocks non-HTTP(S) schemes, embedded credentials, `localhost`, `*.local`, `*.internal`, RFC1918 private IPv4 ranges (`10.x`, `172.16–31.x`, `192.168.x`), link-local/cloud metadata (`169.254.x`), CGNAT (`100.64–127.x`), obfuscated hex/octal/integer IPs, and loopback/ULA/IPv4-mapped IPv6 addresses across both initial URLs and up to `3` manual redirect hops.
- **Web Crypto PBKDF2 Authentication ([`crypto.ts`](apps/worker/src/utils/crypto.ts)):** Zero native Node/bcrypt dependencies — uses native `crypto.subtle` PBKDF2-HMAC-SHA256 (`100,000` iterations, Cloudflare Workers limit) with a random 128-bit salt and constant-time comparison, paired with `HS256` JWT Bearer verification via Hono middleware.
- **Controlled Concurrency Monitoring ([`checker.ts`](apps/worker/src/services/checker.ts)):** Checks active endpoints in batches of `5` using `Promise.allSettled()` and per-monitor `AbortController` timeouts so slow or failing targets never stall the cron run.
- **D1 Query Batching & Indexing:** Persists every check insert and monitor status update in a single atomic `env.DB.batch()` call. Queries use SQLite window functions (`ROW_NUMBER() OVER (PARTITION BY ...)`) and composite indexes on `checks(monitor_id, checked_at DESC)` and `incidents(monitor_id, status)` to stay well within free-tier query limits.
- **Automated 30-Day Data Retention:** A daily midnight UTC cron (`0 0 * * *`) prunes `checks` rows older than 30 days (`DELETE FROM checks WHERE checked_at < datetime('now', '-30 days')`) to keep D1 storage lean and predictable.

---

## Monorepo Structure

```text
.
├── apps/
│   ├── web/                 # React 18 + Vite + TypeScript + Tailwind + Recharts
│   └── worker/              # Cloudflare Workers + Hono + Zod + D1 backend
│       ├── migrations/      # D1 SQL schema migrations
│       └── src/
│           ├── middleware/  # JWT auth middleware
│           ├── routes/      # auth, monitors, incidents, public status
│           ├── services/    # checker, incidentEngine, notifier (Resend)
│           └── utils/       # Web Crypto PBKDF2 + SSRF URL validator
├── load-tests/              # Locust load tests & pandas/matplotlib analyzer
├── .github/workflows/       # CI/CD (typecheck, build, D1 migrate, deploy)
├── docker-compose.yml       # Local stack (web + worker + optional locust)
└── DESIGN.md                # Extracted Stitch observability dark design tokens
```

---

## Load Testing & Benchmarks

PulseWatch ships with a **Locust** load test targeting `GET /api/health` and `GET /api/public/status/:slug` with automatic SLO enforcement (exits non-zero if failure rate `> 2%` or P95 latency `> 1000ms`), plus a Python script that prints a Markdown summary and generates a dark-themed chart.

![PulseWatch API Load Test Benchmark](load-tests/benchmark_chart.png)

### Run Load Tests Locally or Against Production

```bash
# 1. Install Python dependencies
pip install -r load-tests/requirements.txt

# 2. Run headless Locust benchmark (writes CSVs + checks SLOs)
STATUS_SLUG=your-workspace-slug locust \
  -f load-tests/locustfile.py \
  --host https://pulsewatch-worker.pulsewatch-yash.workers.dev \
  --users 50 --spawn-rate 10 --run-time 60s --headless \
  --csv=load-tests/results

# 3. Print Markdown summary table and generate load-tests/benchmark_chart.png
python load-tests/analyze_results.py
```

*(On PowerShell, set the slug with `$env:STATUS_SLUG = "your-workspace-slug"` before running `locust`.)*

---

## Local Development Setup

### Option 1: npm Workspaces (Recommended)

**Prerequisites:** Node.js `20+`, npm `10+`

```bash
# 1. Install all workspace dependencies
npm install

# 2. Configure local Worker secrets (gitignored)
cat << 'EOF' > apps/worker/.dev.vars
JWT_SECRET=replace-with-a-long-random-secret
RESEND_API_KEY=
ALERT_FROM_EMAIL=onboarding@resend.dev
EOF

# 3. Configure local Web API endpoint (gitignored)
echo "VITE_API_URL=http://127.0.0.1:8787" > apps/web/.env.local

# 4. Apply D1 schema locally
npm run db:migrate:local --workspace=apps/worker

# 5. Start Worker API (port 8787) and React app (port 5173)
npm run dev --workspace=apps/worker
npm run dev --workspace=apps/web
```

### Option 2: Docker Compose

```bash
# Start Worker (8787) and Web (5173)
docker compose up --build

# Include the optional Locust web UI (http://localhost:8089)
STATUS_SLUG=demo docker compose --profile loadtest up --build
```

---

## CI/CD Pipeline

Every push and pull request to `main` runs [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml):

1. **`validate`:** Installs dependencies with `npm ci`, runs `typecheck` on both `apps/worker` and `apps/web`, and verifies the production Vite build.
2. **`deploy-worker`:** On pushes to `main` after validation passes, applies remote D1 migrations (`d1 migrations apply pulsewatch-db --remote`) and deploys the Worker via `cloudflare/wrangler-action@v3`.

**Required GitHub Repository Secrets:**
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
