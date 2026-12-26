# BHUSHANOID
### Fatality-First Road Hazard & Blackspot Risk-Intelligence Engine

BHUSHANOID is a road-hazard intelligence prototype designed around vulnerable road user (VRU) safety in Indian mixed-traffic environments. It structures road-hazard reports, calculates a transparent risk-priority score, ranks corridor hazards, recommends responsible agencies and service-level targets, and provides operator-facing workflows for review and action.

> **Project status:** Software proof of concept (PoC). The repository includes a working web application and deterministic risk-engine logic. Production CCTV/RTSP ingestion, field validation, municipal ticketing integration, and real-world crash-impact evaluation must be treated as separate deployment and validation workstreams—not as capabilities proven by the current source code.

[![TypeScript](https://img.shields.io/badge/TypeScript-application-blue)]()
[![React](https://img.shields.io/badge/React-19-61DAFB)]()
[![Vite](https://img.shields.io/badge/Vite-build-646CFF)]()
[![Node.js](https://img.shields.io/badge/Node.js-server-339933)]()
[![Status](https://img.shields.io/badge/status-software%20PoC-orange)]()

## Table of contents
- [Problem and objective](#problem-and-objective)
- [System workflow](#system-workflow)
- [Implemented capabilities](#implemented-capabilities)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Risk model](#risk-model)
- [Hazard taxonomy](#hazard-taxonomy)
- [Repository structure](#repository-structure)
- [Getting started](#getting-started)
- [Environment configuration](#environment-configuration)
- [Development commands](#development-commands)
- [API surface](#api-surface)
- [Data and security](#data-and-security)
- [Current limitations and validation needs](#current-limitations-and-validation-needs)
- [Roadmap](#roadmap)
- [Git workflow](#git-workflow)
- [Contributing](#contributing)
- [Research and references](#research-and-references)
- [Disclaimer](#disclaimer)

## Problem and objective

Road hazards are often reported as isolated complaints, while agencies need to decide which locations require attention first. BHUSHANOID explores a fatality-first prioritization workflow for hazards that can disproportionately affect two-wheeler riders, pedestrians, and other vulnerable road users.

The prototype models a Bengaluru arterial-corridor context and focuses on six hazard classes: potholes, wrong-side two-wheelers, unmarked speed breakers, waterlogging, broken streetlights, and obscured pedestrian crossings.

The product objective is to move from **hazard observation → structured assessment → risk-based prioritization → agency recommendation → trackable action workflow**.

## System workflow

```mermaid
flowchart LR
    A[Hazard input<br/>sample / manual / text / image] --> B[Structured hazard record]
    B --> C[Deterministic risk engine]
    C --> D[Risk score and risk band]
    D --> E[Ranked corridor view]
    E --> F[Agency and SLA recommendation]
    F --> G[Operator review and ticket workflow]
    G --> H[Export / persistence where configured]
```

The intended longer-term deployment concept includes municipal CCTV and fleet dashcam sources. The checked-in source currently demonstrates sample data, manual/text ingestion, optional AI-assisted image/text analysis, and operator workflows. It does **not** establish a production RTSP camera pipeline.

## Implemented capabilities

The following are evidenced by the checked-in application source:

- React/TypeScript operations dashboard with KPI, map/corridor, filtering, and hazard-detail views.
- Six typed hazard categories and three lighting states.
- Deterministic risk scoring with lighting and monsoon multipliers.
- Peak-evening and monsoon scenario simulation.
- Risk-based sorting and Low / Moderate / Critical bands.
- Hazard-to-agency mapping and recommended SLA hours.
- English, Hindi, and Kannada citizen-alert text generation.
- CSV export with spreadsheet-formula neutralization.
- Local deterministic parsing of text descriptions into draft hazard records.
- Optional Gemini-backed image/text analysis and other AI-assisted panels, subject to server configuration and provider availability.
- Three-dimensional corridor visualization using Three.js.
- Firebase authentication/client integration and Firestore rules.
- Express server endpoints for AI workflows and database operations.
- PostgreSQL/Drizzle schema for users, hazard reports, and action tickets.

Feature availability can depend on credentials, cloud configuration, database provisioning, and runtime environment. A UI panel or API route alone does not prove that an external service is configured or operational.

## Technology stack

| Layer | Technologies evidenced in repository |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS 4 |
| Visualization | Three.js |
| Server | Node.js, Express, TypeScript via `tsx` |
| Generative AI | Google Gen AI SDK (`@google/genai`) |
| Identity | Firebase Authentication; Firebase Admin token verification |
| Document store | Firestore client/rules |
| Relational persistence | PostgreSQL, `pg`, Drizzle ORM |
| Realtime | `ws` dependency present; confirm actual deployment use before relying on it |
| Testing | Node test API in `src/utils/riskEngine.test.ts` |

## Architecture

```mermaid
flowchart TB
    U[Operator] --> UI[React application]
    UI -->|HTTP /api/*| API[Express server]
    UI --> FE[Client-side risk and presentation modules]
    FE --> RE[Risk engine]
    API --> AI[Google Gemini services]
    API --> AUTH[Firebase Admin token verification]
    API --> PG[(PostgreSQL via Drizzle)]
    UI --> FS[(Firebase client / Firestore)]
    RE --> DASH[KPIs, rankings, alerts, CSV]
    API --> PANELS[AI suite: analysis, decisions, transcription, chat, SVG, video]
```

### Architectural notes

- `src/utils/riskEngine.ts` contains the deterministic scoring, scenario evaluation, agency mapping, KPI calculation, alert generation, CSV generation, and local text parser.
- `src/data/sampleHazards.ts` supplies the sample corridor dataset used by the prototype.
- `src/types/hazard.ts` defines the core hazard, simulation, evaluation, and KPI types.
- `server.ts` hosts the Express API and serves the Vite application.
- `server/geminiClients.ts` centralizes Google Gen AI client instances.
- `src/db/schema.ts` defines PostgreSQL tables for users, hazard reports, and action tickets.
- `src/middleware/auth.ts` verifies Firebase ID tokens for protected server workflows.
- `firestore.rules` defines owner-scoped Firestore access rules.

The repository contains both Firestore and PostgreSQL integration surfaces. Their intended source-of-truth responsibilities, duplication boundaries, migration strategy, and production ownership model should be documented before production rollout.

## Risk model

The current implementation uses:

\[
R = \min\left(100,\operatorname{round}(S \times V \times M_l \times M_w \times 4)\right)
\]

Where:

| Variable | Meaning | Current implementation |
|---|---|---|
| `S` | Hazard severity | Clamped to 1–10 |
| `V` | VRU exposure | Clamped to 1.0–2.5 |
| `M_l` | Lighting multiplier | Daylight 1.00; Dusk 1.15; Night/Unlit 1.35 |
| `M_w` | Monsoon multiplier | Dry 1.00; Monsoon active 1.25 |
| `4` | Scale factor | `RISK_FORMULA_SCALE = 4` |
| `R` | Risk score | Rounded and capped at 100 |

Risk bands in code:
- **Low:** 0–39
- **Moderate:** 40–69
- **Critical:** 70–100

Peak-evening simulation currently changes effective lighting (Daylight → Dusk; other states → Night/Unlit) and increases VRU exposure by 0.25, capped at 2.5. Monsoon simulation can activate the monsoon multiplier.

### Example

For severity `8`, VRU exposure `1.5`, Night/Unlit `1.35`, and monsoon `1.25`:

\[
R = \min(100,\operatorname{round}(8 \times 1.5 \times 1.35 \times 1.25 \times 4)) = 100
\]

### Important model limitation

This is a **prioritization heuristic**, not a statistically calibrated probability of a crash or fatality. The source also calculates illustrative annual crash exposure and impact KPIs using fixed coefficients (`6.4`, `0.25`, and `0.16`). These values require traceable empirical justification and validation against exposure and crash datasets before they are presented as predictive or causal impact estimates. Do not interpret dashboard estimates as measured crashes prevented or lives saved.

## Hazard taxonomy

| Hazard type | Current agency mapping in risk engine |
|---|---|
| Pothole | PWD |
| Wrong-Side 2W | Traffic Police |
| Unmarked Speed Breaker | PWD |
| Waterlogging | PWD |
| Broken Streetlight | BESCOM/Lighting |
| Obscured Crossing | PWD |

These are prototype routing recommendations. Actual jurisdiction and escalation paths must be verified with the relevant local authority before operational use.

## Repository structure

```text
.
├── src/
│   ├── components/       # Dashboard, ingestion, records and visualization UI
│   ├── data/              # Sample hazard data
│   ├── db/                # Drizzle schema and PostgreSQL setup
│   ├── lib/               # Firebase client/admin integrations
│   ├── middleware/        # Server authentication middleware
│   ├── types/             # Shared TypeScript domain types
│   ├── utils/             # Risk engine and tests
│   ├── App.tsx
│   └── main.tsx
├── server/
│   └── geminiClients.ts   # Google Gen AI client configuration
├── server.ts              # Express API and Vite integration
├── firestore.rules        # Firestore access-control rules
├── security_spec.md       # Firestore security requirements
├── .env.example           # Environment variable template
├── package.json
├── package-lock.json
└── vite.config.ts
```

## Getting started

### Prerequisites

- Node.js compatible with the installed Vite and TypeScript versions.
- npm.
- Optional: Google Gemini API key for provider-backed AI features.
- Optional: Firebase project configuration for authentication/Firestore features.
- Optional: PostgreSQL instance and credentials for relational database features.

Check the Node version required by the installed Vite release before choosing a deployment runtime.

### Installation

```bash
git clone https://github.com/<YOUR-USERNAME>/<YOUR-REPOSITORY>.git
cd <YOUR-REPOSITORY>
npm ci
```

If you do not have a committed lockfile, use `npm install` instead. This repository currently includes `package-lock.json`, so `npm ci` is preferred for reproducible installs.

### Run locally

```bash
npm run dev
```

The `dev` script starts `tsx server.ts`. The Express server integrates the Vite development middleware. Use the local URL printed by the server.

## Environment configuration

Create a local environment file based on the example:

```bash
cp .env.example .env
```

Never commit `.env`, `.env.local`, service-account JSON, private keys, or production credentials.

The checked-in `.env.example` currently documents:

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Server-side Google Gemini API access |
| `APP_URL` | Hosted application URL used for app URL/callback-related behavior |

The database module also reads the following PostgreSQL variables. Add them to your local `.env` only if PostgreSQL-backed routes are being used:

```dotenv
SQL_HOST=localhost
SQL_USER=your_local_user
SQL_PASSWORD=replace_me
SQL_DB_NAME=bhushanoid
```

Firebase configuration is supplied through the Firebase client/admin configuration files and environment/runtime setup. Review `src/lib/firebase.ts`, `src/lib/firebase-admin.ts`, and deployment configuration before enabling authentication or persistence. Never paste real credentials into GitHub issues, commits, screenshots, or chat.

## Development commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start Express + Vite development server |
| `npm run build` | Build the frontend with Vite |
| `npm start` | Start the server entry point |
| `npm run preview` | Run Vite preview (frontend build preview) |
| `npm run lint` | Run TypeScript compiler checks (`tsc --noEmit`) |
| `npx tsx --test src/utils/riskEngine.test.ts` | Run the risk-engine Node tests |

The package currently does not define an `npm test` script. Consider adding one after confirming the command in the target environment:

```json
{
  "scripts": {
    "test": "tsx --test src/utils/riskEngine.test.ts"
  }
}
```

Then run:

```bash
npm test
```

## API surface

The Express server currently declares these routes:

| Method | Route | Purpose (high-level, inferred from route and handler) |
|---|---|---|
| `GET` | `/api/status` | Runtime/status information |
| `POST` | `/api/analyze-hazard` | AI-assisted hazard analysis |
| `POST` | `/api/decide-hazard` | Decision/triage workflow |
| `POST` | `/api/generate-layered-svg` | Layered SVG generation |
| `POST` | `/api/transcribe-audio` | Audio transcription |
| `POST` | `/api/chat` | Command/chat workflow |
| `POST` | `/api/generate-video` | Video generation workflow |
| `GET` | `/api/db/records` | Retrieve persisted records |
| `POST` | `/api/db/hazards` | Create a hazard record |
| `DELETE` | `/api/db/hazards/:id` | Delete a hazard record |
| `POST` | `/api/db/tickets` | Create an action ticket |
| `GET` | `*` | Application fallback |

For exact request/response schemas, authentication requirements, validation rules, rate limits, and error codes, inspect the relevant route handlers in `server.ts`. This README intentionally does not invent payload contracts.

## Data and security

- Keep secrets server-side; do not expose Gemini or Firebase Admin credentials to browser code.
- Firebase ID tokens are verified by server middleware for protected record workflows.
- Firestore rules use default-deny behavior and owner-scoped access for users and snapshots.
- The PostgreSQL schema includes user, hazard-report, and action-ticket tables.
- CSV export escapes cells and prefixes potentially dangerous spreadsheet formula characters.
- Treat uploaded road images, video, audio, coordinates, and camera footage as potentially sensitive data. Define retention, access, consent, and redaction policies before collecting real footage.
- Add request rate limits, upload size limits, structured audit logs, dependency scanning, and security tests before public production deployment.

Read [`docs/SECURITY_AND_PRIVACY.md`](docs/SECURITY_AND_PRIVACY.md) and [`security_spec.md`](security_spec.md).

## Current limitations and validation needs

The repository should currently be represented as a software PoC, not a live municipal deployment. Key gaps to close:

1. **Camera ingestion:** Implement and test a real RTSP/video ingestion service, frame sampling, reconnect handling, and camera health monitoring if live CCTV is a product requirement.
2. **Detection performance:** Evaluate each hazard class with a labeled dataset and report precision, recall, F1, false-positive rate, and performance by lighting/weather conditions.
3. **Geospatial provenance:** Verify coordinates, corridor boundaries, and map matching against authoritative GIS data. Sample locations are not proof of live hazard observations.
4. **Risk calibration:** Fit and validate model weights using historical crash, traffic-volume, VRU exposure, road geometry, lighting, and weather data.
5. **Impact evaluation:** Use a pre-registered pilot design and appropriate comparison corridors; separate association from causal impact.
6. **Agency workflows:** Obtain formal agreement, confirm ownership, integrate authorized ticketing interfaces, and measure ticket acknowledgement and closure.
7. **Data architecture:** Define whether Firestore or PostgreSQL is authoritative for each entity and implement consistent migrations/backups.
8. **Security:** Threat-model public upload and AI endpoints; verify auth coverage, authorization, quotas, retention, and abuse controls.

## Roadmap

### Phase 1 — Reproducible engineering baseline
- [ ] Confirm clean install and build on a documented Node version.
- [ ] Add automated test command and CI.
- [ ] Add lint/type-check and dependency audit to CI.
- [ ] Document all environment variables and deployment configuration.
- [ ] Add API request/response schemas.

### Phase 2 — Data and model validation
- [ ] Establish data dictionary and source provenance.
- [ ] Create a labeled validation dataset for all six hazard types.
- [ ] Benchmark AI-assisted detection by class and condition.
- [ ] Calibrate risk weights against historical crash and exposure data.
- [ ] Replace or clearly label illustrative crash-prevention coefficients.

### Phase 3 — Operational pilot
- [ ] Secure authorized CCTV/dashcam sample feeds.
- [ ] Build RTSP ingestion and event review pipeline.
- [ ] Integrate one agency workflow with written approval.
- [ ] Run a shadow pilot before automated dispatch.
- [ ] Track detection quality, ticket latency, closure time, and safety outcomes.

### Phase 4 — Scale and governance
- [ ] Multi-corridor and multi-city configuration.
- [ ] Monitoring, observability, uptime and incident response.
- [ ] Privacy impact assessment and retention controls.
- [ ] Model drift and periodic recalibration.
- [ ] Independent evaluation of safety outcomes.

## Git workflow

See [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md) for copy-paste commands covering initial repository setup, branch naming, commits, pushing, pull requests, releases, and troubleshooting.

Quick start for a new GitHub repository:

```bash
git init
git add .
git commit -m "chore: initialize BHUSHANOID repository"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/<YOUR-REPOSITORY>.git
git push -u origin main
```

Before the first push, verify that no secrets or generated files are staged:

```bash
git status
git diff --cached
git check-ignore -v .env
```

## Contributing

Contributions should be scoped, testable, and documented. For changes to the risk model, include:
- The mathematical rationale.
- Data or evidence supporting the change.
- Unit tests for boundary conditions.
- Before/after examples.
- A note on whether the change affects comparability with previous scores.

For AI detection changes, include dataset provenance, labeling protocol, evaluation metrics, and known failure modes. See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Research and references

The idea submission references Ministry of Road Transport and Highways (MoRTH) annual road-accident reporting for national context. Add the exact report year, table/page, URL, and extraction date before publishing numerical claims. The current risk coefficients and target impact values are project assumptions unless separately validated.

A research register is maintained in [`docs/RESEARCH_REGISTER.md`](docs/RESEARCH_REGISTER.md).

## Disclaimer

BHUSHANOID is a decision-support prototype. Risk scores and suggested SLAs are prioritization aids, not guarantees of crash probability, legal determinations, or substitutes for qualified engineering and traffic-safety review. Do not use the prototype as the sole basis for emergency response, enforcement, road closure, or public safety decisions.
