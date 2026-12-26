# Technical architecture

## Scope

This document describes the architecture visible in the supplied BHUSHANOID source archive. It is a source-based architecture inventory, not proof of production deployment.

## Logical components

### Client application
- `src/App.tsx` composes the main application.
- `src/components/` contains dashboard and workflow panels.
- `src/types/hazard.ts` defines shared domain types.
- `src/data/sampleHazards.ts` provides the sample corridor records.
- `src/utils/riskEngine.ts` implements deterministic domain calculations and formatting.

### Express application server
- `server.ts` defines the HTTP API and Vite integration.
- `server/geminiClients.ts` creates Google Gen AI SDK clients.
- `src/middleware/auth.ts` verifies Firebase ID tokens using Firebase Admin.
- `src/lib/firebase-admin.ts` and `src/lib/firebase.ts` provide server/client Firebase setup.

### Persistence
- `src/db/schema.ts` declares PostgreSQL tables using Drizzle:
  - `users`
  - `hazard_reports`
  - `action_tickets`
- `src/db/index.ts` creates a PostgreSQL connection pool.
- `firestore.rules` defines owner-scoped access for Firestore `users` and `snapshots` documents.
- The source therefore contains two persistence technologies. Define ownership, synchronization, backup, and migration responsibilities before production use.

## Request flow

```mermaid
sequenceDiagram
    participant Operator
    participant React
    participant Express
    participant Gemini
    participant Store as Data store

    Operator->>React: Submit hazard description/image
    React->>Express: POST /api/analyze-hazard
    Express->>Gemini: Optional provider-backed analysis
    Gemini-->>Express: Structured analysis
    Express-->>React: Hazard draft
    React->>React: Validate/review draft and calculate risk
    React-->>Operator: Display score and suggested action
    Operator->>React: Save or dispatch workflow
    React->>Express: Persistence API (when configured)
    Express->>Store: Verify and persist record
    Store-->>Express: Result
    Express-->>React: Response
```

The exact endpoint payloads and authorization requirements must be read from the corresponding handlers in `server.ts`; this diagram is conceptual.

## API route inventory

| Method | Path |
|---|---|
| GET | `/api/status` |
| POST | `/api/analyze-hazard` |
| POST | `/api/decide-hazard` |
| POST | `/api/generate-layered-svg` |
| POST | `/api/transcribe-audio` |
| POST | `/api/chat` |
| POST | `/api/generate-video` |
| GET | `/api/db/records` |
| POST | `/api/db/hazards` |
| DELETE | `/api/db/hazards/:id` |
| POST | `/api/db/tickets` |
| GET | `*` (application fallback) |

## Important boundaries

1. **No verified RTSP service:** The reviewed source archive does not establish a production RTSP ingestion, camera lifecycle, or frame-processing pipeline.
2. **AI is optional and credential-dependent:** The Google Gen AI SDK clients are configured from `GEMINI_API_KEY`. Provider calls can fail due to missing credentials, quotas, model availability, or network issues.
3. **Sample data is not field telemetry:** Sample hazards and modeled coordinates must be labeled as demo data.
4. **AI output is a draft:** Machine-generated hazard type, coordinates, severity, and confidence should be reviewed before operational action.
5. **External agency routing is not proven:** Agency names and SLA recommendations are local application logic; actual ticket dispatch needs authorized integration.
6. **Persistence needs an explicit design:** Firestore and PostgreSQL both appear in the source; decide which system owns each record type.
