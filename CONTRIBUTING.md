# Contributing to BHUSHANOID

Thank you for helping improve BHUSHANOID.

## Contribution principles
- Keep changes focused and reviewable.
- Do not commit credentials, personal data, raw CCTV footage, or unlicensed datasets.
- Label synthetic and sample data clearly.
- Preserve traceability between risk scores and their input values.
- Treat AI-generated fields as untrusted until validated.
- Do not describe simulated capabilities as deployed capabilities.

## Before opening a pull request

Run:

```bash
npm ci
npm run lint
npm run build
npx tsx --test src/utils/riskEngine.test.ts
git diff --check
```

If a command fails, include the error and explain whether it is pre-existing or introduced by the change.

## Risk-engine changes

Every risk-engine PR must include:
1. Rationale for the change.
2. Formula/parameter change, if applicable.
3. Unit tests for nominal and boundary values.
4. Example score calculations.
5. Impact on ranking and risk bands.
6. Evidence supporting any new coefficient.
7. Explicit note if scores are no longer comparable with earlier versions.

## AI/detection changes

Include:
- Model and version.
- Dataset provenance and license.
- Labeling methodology.
- Train/validation/test split strategy.
- Per-class metrics and confusion matrix.
- Failure modes by lighting/weather/occlusion.
- Human review and fallback behavior.

## Pull request checklist
- [ ] Scope is clear and minimal.
- [ ] Tests added or updated.
- [ ] Type check and build pass.
- [ ] No secrets or sensitive data included.
- [ ] Documentation updated.
- [ ] UI screenshots added where useful.
- [ ] Claims distinguish measured results from estimates.
