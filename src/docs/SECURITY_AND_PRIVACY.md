# Security, privacy, and operational controls

## Existing controls visible in source

- `.gitignore` ignores `.env*` while allowing `.env.example`.
- Firebase Admin ID-token verification is implemented in `src/middleware/auth.ts`.
- Firestore rules use default-deny behavior and owner-scoped access for user profiles and snapshots.
- `security_spec.md` documents negative test cases for unauthorized access and invalid writes.
- CSV export neutralizes spreadsheet formula-leading characters.

These controls do not constitute a complete security audit.

## Pre-production checklist

### Secrets and configuration
- [ ] Rotate any credentials that have ever been committed or shared.
- [ ] Store production secrets in a managed secret store.
- [ ] Keep Gemini and Firebase Admin credentials server-side.
- [ ] Use least-privilege service accounts.
- [ ] Separate development, staging, and production projects.

### API security
- [ ] Verify authentication on every private endpoint.
- [ ] Enforce object-level authorization for every record read, update, and delete.
- [ ] Validate all request bodies with explicit schemas.
- [ ] Add request rate limits and abuse controls.
- [ ] Enforce upload byte limits and MIME/content inspection.
- [ ] Reject malformed data URLs and unexpected encodings.
- [ ] Add timeouts and bounded retries for provider calls.
- [ ] Avoid returning stack traces or provider secrets to clients.
- [ ] Add CSRF/CORS policy appropriate to deployment architecture.

### Road-scene privacy
- [ ] Obtain authorization for CCTV/dashcam footage.
- [ ] Document purpose limitation and lawful basis.
- [ ] Minimize collection and retention.
- [ ] Blur faces and vehicle registration plates where appropriate.
- [ ] Restrict access to raw footage and maintain access logs.
- [ ] Define deletion, incident response, and data-subject request processes.
- [ ] Assess whether location/time data can identify individuals.

### AI governance
- [ ] Treat AI output as untrusted input.
- [ ] Validate model output against strict schemas and allowed enums.
- [ ] Require human confirmation before dispatch or enforcement.
- [ ] Log model/provider/version, prompt version, and reviewed output.
- [ ] Evaluate hallucinated coordinates, severity, and hazard class.
- [ ] Define fallback behavior when AI is unavailable.

### Infrastructure
- [ ] TLS everywhere.
- [ ] Secure database networking and backups.
- [ ] Dependency and container scanning.
- [ ] Centralized logs, metrics, alerting, and audit trails.
- [ ] Document incident response and recovery objectives.

## Data classification proposal

| Data | Suggested classification | Handling |
|---|---|---|
| Public road geometry | Public or licensed | Verify source license |
| Synthetic sample hazards | Demo | Label as synthetic/sample |
| Real hazard reports | Operational | Access control and retention |
| CCTV/dashcam media | Sensitive | Restricted access, minimization, retention |
| User identity/profile | Personal data | Least privilege and deletion process |
| API credentials | Secret | Secret manager only |

## Important note

Do not upload real CCTV footage, personal data, service-account keys, database dumps, or `.env` files to a public GitHub repository.
