<div align="center">

# 🛡️ VMS Gate

**Full-Stack Visitor Management System (VMS) & Physical Access Control Dashboard**

*Real-time turnstile telemetry, Indonesian e-KTP OCR onboarding, RFID badge lifecycle management, and multi-dimensional pivot analytics.*

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=111827" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Fluent_UI-v9-7C6EE6?style=for-the-badge&logo=microsoft&logoColor=white" alt="Fluent UI v9" />
  <img src="https://img.shields.io/badge/Express-Node_22-10B981?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/Drizzle_ORM-SQLite_%7C_Postgres-C5F74F?style=for-the-badge&logo=drizzle&logoColor=111827" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/Storage-RustFS_%2F_S3-F97316?style=for-the-badge&logo=amazons3&logoColor=white" alt="RustFS S3" />
  <img src="https://img.shields.io/badge/Vision_OCR-Gemini_%2B_Sharp-8B5CF6?style=for-the-badge" alt="Gemini Vision OCR" />
  <img src="https://img.shields.io/badge/Realtime-WebSocket_%2B_SSE-0EA5E9?style=for-the-badge" alt="WebSocket & SSE" />
</p>

[Screenshots](#-screenshots) • [Project Structure](#-project-structure) • [System Architecture](#-system-architecture) • [Tech Stack](#-tech-stack) • [How to Build](#-how-to-build) • [How to Deploy](#-how-to-deploy)

</div>

---

## ✨ Highlights

- **Real-Time Access Operations:** Live WebSocket + SSE event streaming for turnstile scans, denied-entry alerts, badge checkouts, and automatic overstay detection.
- **Indonesian e-KTP Vision OCR & Webcam Capture:** Multi-step visitor registration with live camera capture, Sharp orientation/contrast normalization, and Gemini Vision (`@google/genai` Interactions API) structured JSON extraction for 16-digit NIK, full name, birth date, and address.
- **Privacy & Security by Design:** 16-digit NIKs are encrypted at rest (`AES-256-GCM`), indexed via salted SHA-256 hashes, masked in UI responses (`317105******4002`), and automatically redacted from structured JSON server logs (`X-Request-Id` traced).
- **Dual-Dialect Persistence & S3 Storage:** Switch seamlessly between zero-config local **SQLite** (`better-sqlite3`) and **PostgreSQL** (`pg`) via `DB_DIALECT`, paired with **RustFS** (`@aws-sdk/client-s3`) object storage for portraits and e-KTP scans.
- **Server-Side Pivot Grid & CSV Export:** Multi-axis visit analytics grouped by floor, room/zone, company, host, purpose, verification method, and WIB daily/hourly time buckets.

---

## 📸 Screenshots

> All screenshots below are captured directly from the live running application.

### 1. Visitor Access Overview (`/` )
Real-time KPI cards with computed WIB day-over-day deltas, hourly turnstile traffic bar chart (`08:00`–`18:00`), access method split donut chart, recent turnstile logs, and device health summary.

![Visitor Access Overview](docs/01-overview.png)

### 2. Registered Visitors Directory (`/visitors`)
Searchable, paginated 4-column visitor directory with status filter chips (`All`, `Inside Building`, `Overstay`, `Checked Out`, `KTP Verified`), RFID badge tags, and room clearance badges.

![Registered Visitors Directory](docs/02-visitors.png)

### 3. Visitor Detail & e-KTP Verification (`/visitors/:id`)
Full visitor profile featuring live-verify portrait framing, masked NIK credentials, RustFS-backed e-KTP mapping preview, time-validity progress bar, `Extend +1h` / `Revoke` / `Check Out` actions, and room-level access history.

![Visitor Detail Page](docs/03-visitor-detail.png)

### 4. e-KTP Onboarding & Webcam Capture Modal
3-step registration workflow supporting real browser camera capture, image upload, Gemini Vision structured e-KTP field extraction, RFID inventory binding, and per-zone access clearance assignment.

![Add Visitor Onboarding Modal](docs/08-add-visitor-modal.png)

### 5. Visit Analytics & Pivot Grid (`/visit-logs`)
Multi-dimensional server-aggregated pivot table supporting dynamic row dimensions (`Floor`, `Purpose`, `Company`, `Host`, `Zone`), column buckets (`Daily`, `Hourly`, `Method`, `Status`), expandable hierarchy rows, and Excel-ready CSV export.

![Visit Analytics & Pivot Grid](docs/04-visit-logs-pivot.png)

### 6. Access Zones & Clearance Levels (`/access-zones`)
Floor-by-floor security boundary manager for turnstiles, biometric face terminals, KTP kiosks, and door readers with instant online/offline toggling and new zone provisioning.

![Access Zones Page](docs/05-access-zones.png)

### 7. Devices, Turnstiles & Live Physical Access Simulator (`/devices`)
Hardware health inventory paired with a live `POST /api/access/verify` physical gate simulator to test RFID taps and facial recognition rules against real zone permissions and validity windows.

![Devices & Access Simulator](docs/06-devices.png)

### 8. System Settings & Overstay Scheduler (`/settings`)
Facility policy controls (default visit hours, overstay scan interval), live database/storage diagnostics, and manual overstay sweep trigger.

![System Settings Page](docs/07-settings.png)

---

## 📁 Project Structure

```text
vms-gate/
├── docs/                              # Real application screenshots for documentation
│   ├── 01-overview.png
│   ├── 02-visitors.png
│   ├── 03-visitor-detail.png
│   ├── 04-visit-logs-pivot.png
│   ├── 05-access-zones.png
│   ├── 06-devices.png
│   ├── 07-settings.png
│   └── 08-add-visitor-modal.png
├── server/                            # Express backend, Drizzle schemas, OCR & S3 services
│   ├── config.ts                      # Runtime environment configuration & encryption key loader
│   ├── db/
│   │   ├── index.ts                   # Dual-driver Drizzle bootstrap (sqlite / postgres)
│   │   ├── schema.sqlite.ts           # SQLite table definitions
│   │   ├── schema.pg.ts               # PostgreSQL table definitions
│   │   └── seed.ts                    # Initial building zones, RFID cards, visitors & logs seeder
│   ├── routes/
│   │   └── api.ts                     # REST endpoints (/api/overview, /visitors, /ocr/ktp, /pivot, etc.)
│   ├── services/
│   │   ├── crypto.ts                  # AES-256-GCM NIK encryption, SHA-256 hashing & masking
│   │   ├── gemini.ts                  # Shared server-side @google/genai client
│   │   ├── ktpOcr.ts                  # Sharp normalization + Gemini Vision e-KTP extractor & NIK validator
│   │   ├── logger.ts                  # Structured JSON logger with secret redaction & X-Request-Id
│   │   ├── realtime.ts                # WebSocket (/ws) + SSE (/api/events) broadcaster
│   │   └── scheduler.ts               # Periodic overstay scanner & alert emitter
│   └── storage/
│       └── objectStorage.ts           # RustFS / S3-compatible client with local bucket fallback
├── src/                               # React 19 + Fluent UI v9 frontend
│   ├── api/
│   │   └── client.ts                  # Typed REST client & error normalization
│   ├── components/
│   │   ├── AddVisitorModal.tsx        # 3-step webcam / e-KTP OCR / RFID onboarding dialog
│   │   ├── AppShell.tsx               # Floating rail, top pill nav, notifications & admin menu
│   │   └── StatusPill.tsx             # Consistent semantic status badges
│   ├── pages/
│   │   ├── OverviewPage.tsx
│   │   ├── VisitorsPage.tsx
│   │   ├── VisitorDetailPage.tsx
│   │   ├── VisitLogsPivotPage.tsx
│   │   ├── AccessZonesPage.tsx
│   │   ├── DevicesPage.tsx
│   │   └── SettingsPage.tsx
│   ├── App.tsx                        # SPA routing, WebSocket listener & state coordination
│   ├── theme.ts                       # Custom Fluent UI v9 light-pastel theme tokens
│   ├── types.ts                       # Shared TypeScript interfaces
│   ├── index.css                      # Tailwind CSS v4 entry & subtle surface utilities
│   └── main.tsx                       # React root mount
├── server.ts                          # Unified HTTP + WebSocket + Vite/Static entrypoint
├── index.html                         # HTML shell & OpenGraph metadata
├── package.json
├── tsconfig.json
├── vite.config.ts
└── .env.example
```

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (React 19 + Fluent UI v9 + Recharts)"]
        UI["Dashboard, Visitors, Pivot Grid, Devices"]
        CAM["WebRTC Webcam Capture"]
        WS_C["WebSocket / SSE Listener"]
    end

    subgraph Server["Backend (Node.js 22 + Express + tsx)"]
        API["REST API (/api/*) + X-Request-Id Tracing"]
        OCR["Sharp + Gemini Vision e-KTP OCR"]
        SEC["AES-256-GCM NIK Crypto & Redaction Logger"]
        WS_S["Realtime Hub (/ws & /api/events)"]
        CRON["Overstay Scheduler (30s interval)"]
    end

    subgraph Data["Persistence & Object Storage"]
        DB[("Drizzle ORM\nSQLite (default) | PostgreSQL")]
        S3[("RustFS / S3 Object Storage\nPortraits & e-KTP Scans")]
    end

    UI <-->|"JSON REST"| API
    CAM -->|"Multipart Image"| OCR
    WS_S -->|"ACCESS_LOG / OVERSTAY_ALERT"| WS_C
    API --> SEC
    API --> OCR
    API <--> DB
    API <--> S3
    CRON --> DB
    CRON --> WS_S
```

### Request & Data Flow
1. **Unified Entrypoint (`server.ts`):** Express serves `/api/*`, attaches `X-Request-Id` tracing and structured JSON logging, mounts the WebSocket server on `/ws`, and serves Vite middlewares in development or prebuilt `dist/` assets in production.
2. **e-KTP Onboarding Pipeline:** Uploaded or webcam-captured e-KTP images are auto-oriented and contrast-normalized via `sharp`, extracted via **Gemini Vision (`@google/genai` Interactions API)** (`gemini-3.5-flash-lite` primary pass with automatic `gemini-4-hydrogen` escalation when needed) using strict JSON schema + Indonesian NIK semantic validation, stored in **RustFS** (or `./data/rustfs-bucket/` if `S3_ENDPOINT` is unset), and served securely via `/api/files/:key` with path-traversal confinement.
3. **Access Control & Overstay Engine:** Physical reader scans (`POST /api/access/verify`) validate device health, active visit priority, zone clearance, facial enrollment, and WIB validity windows—logging every decision and pushing live alerts to connected dashboards.

---

## 🧰 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend UI** | React 19, TypeScript, Microsoft Fluent UI v9 (`@fluentui/react-components`, `@fluentui/react-icons`), Tailwind CSS v4, Lucide Icons |
| **Data Visualization** | Recharts (hourly gradient bar charts, donut charts), custom hierarchical server-aggregated Pivot Grid |
| **Backend Runtime** | Node.js 22, Express 4, `tsx`, `multer`, `ws` (WebSockets) + Server-Sent Events (SSE) |
| **Database & ORM** | Drizzle ORM with dual-driver support: `better-sqlite3` (default local DB) & `pg` (PostgreSQL) |
| **Object Storage** | `@aws-sdk/client-s3` configured for RustFS / any S3-compatible endpoint |
| **OCR & Imaging** | `@google/genai` Vision (`gemini-3.5-flash-lite` + `gemini-4-hydrogen` fallback) + `sharp` image normalization |
| **Security & Observability** | Node `crypto` (`AES-256-GCM` + `SHA-256`), structured JSON logger (`./data/vms-server.log`), automatic secret/NIK redaction |

---

## 🛠️ How to Build

### Prerequisites
- **Node.js** `>= 20.19` (Node 22 recommended)
- **npm** `>= 10`
- *(Optional)* External **PostgreSQL** instance and **RustFS / MinIO / S3** server for production storage

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and adjust values as needed:
```bash
cp .env.example .env
```

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP & WebSocket server port |
| `GEMINI_API_KEY` | *(required for OCR)* | Server-side API key for Gemini Vision e-KTP extraction |
| `DB_DIALECT` | `sqlite` | Database driver (`sqlite` or `postgres`) |
| `SQLITE_PATH` | `./data/vms.db` | SQLite database file path when `DB_DIALECT=sqlite` |
| `DATABASE_URL` | — | PostgreSQL connection URI when `DB_DIALECT=postgres` |
| `NIK_ENCRYPTION_KEY` | *(ephemeral if blank)* | 32+ char secret used to encrypt visitor NIKs at rest |
| `S3_ENDPOINT` | *(local bucket fallback if blank)* | RustFS / S3 endpoint URL (e.g. `http://localhost:9000`) |
| `S3_REGION` | `us-east-1` | S3 region |
| `S3_ACCESS_KEY` | — | S3 / RustFS access key |
| `S3_SECRET_KEY` | — | S3 / RustFS secret key |
| `S3_BUCKET` | `vms-assets` | Bucket name for visitor portraits and e-KTP scans |

### 3. Run in Development
```bash
npm run dev
```
On first boot, VMS Gate automatically creates the schema, initializes object storage, and seeds realistic visitor records, building zones, RFID inventory, and historical logs.

### 4. Type-Check & Build for Production
```bash
# Run strict TypeScript type-checking
npm run lint

# Build optimized frontend bundle into dist/
npm run build
```

---

## 🚀 How to Deploy

### Option A: Single-Server Production (Node.js)
Build the frontend bundle and launch Express in production mode (Express serves both `/api/*`, `/ws`, and static `dist/` assets on one port):

```bash
npm ci
npm run build
NODE_ENV=production PORT=3000 npm start
```

> **Note:** On `npm start`, `package.json` runs `node server.ts` (requires Node.js 22 native TypeScript support, or compile/run via `npx tsx server.ts`).

### Option B: Production with PostgreSQL & RustFS
Set the following environment variables in your container or cloud service (Cloud Run, Fly.io, Railway, ECS, or Docker):

```bash
NODE_ENV=production
PORT=3000
GEMINI_API_KEY=your-server-side-gemini-api-key
DB_DIALECT=postgres
DATABASE_URL=postgres://user:password@db-host:5432/vms_gate
NIK_ENCRYPTION_KEY=replace-with-a-strong-32-byte-random-secret
S3_ENDPOINT=https://rustfs.internal:9000
S3_REGION=us-east-1
S3_ACCESS_KEY=your-rustfs-access-key
S3_SECRET_KEY=your-rustfs-secret-key
S3_BUCKET=vms-assets
```

### Reverse Proxy / Nginx Notes
- **WebSockets:** Forward `Upgrade` and `Connection: upgrade` headers for `/ws`.
- **SSE (`/api/events`):** Disable response buffering (`proxy_buffering off`) so real-time alerts stream immediately.
- **Health Check:** Configure load balancer probes against `GET /api/health`.
