# Risk model and evaluation methodology

## Purpose

The current BHUSHANOID risk engine is a deterministic prioritization heuristic intended to sort reported hazards for operator review. It is not a calibrated crash probability model.

## Formula implemented

\[
R = \min(100, \operatorname{round}(S \times V \times M_l \times M_w \times 4))
\]

Implementation: `src/utils/riskEngine.ts`.

| Input | Meaning | Code behavior |
|---|---|---|
| `S` | Hazard severity | Clamped to [1, 10] |
| `V` | VRU exposure | Clamped to [1.0, 2.5] |
| `M_l` | Lighting condition | 1.00 / 1.15 / 1.35 |
| `M_w` | Monsoon state | 1.00 / 1.25 |
| Scale | Normalization factor | 4 |
| Output | Integer score | Rounded; capped at 100 |

Risk bands:
- Low: 0–39
- Moderate: 40–69
- Critical: 70–100

## Scenario adjustments

The peak-evening scenario:
- Adds 0.25 to VRU exposure, capped at 2.5.
- Converts Daylight to Dusk.
- Converts Dusk and Night/Unlit to Night/Unlit.

The monsoon scenario activates the 1.25 multiplier. The engine computes baseline and simulated scores separately.

## Ranking

Evaluated hazards are sorted by:
1. Descending risk score.
2. Descending hazard severity.
3. Alphabetical location name.

## Agency and SLA logic

The engine maps hazard types to a suggested agency and base SLA hours. For scores of 70 or above, the recommended SLA is halved with a lower bound of two hours. These are application rules and require jurisdictional validation.

## Existing derived impact coefficients

The current code includes:
- `estimated_annual_crashes = (risk_score / 100) × 6.4`
- `estimated_crashes_prevented = total_estimated_annual_crashes × 0.25`
- `estimated_lives_saved = estimated_crashes_prevented × 0.16`

These are fixed coefficients in code. The source archive does not provide a calibration dataset or a derivation that validates them. Label them as illustrative scenario estimates until the coefficients are justified by suitable local data and an independently reviewed methodology.

## Validation plan

### 1. Define the prediction target
Do not mix:
- Hazard presence,
- Crash occurrence,
- Severe injury,
- Fatality,
- Near-miss,
- Agency response priority.

Choose one outcome and prediction horizon for each model.

### 2. Assemble a defensible dataset
Potential data fields:
- Geocoded crash events and severity.
- Traffic volume and vehicle-class composition.
- Pedestrian and two-wheeler exposure.
- Road geometry, surface, junction design.
- Lighting inventory and measured illumination.
- Rainfall and waterlogging observations.
- Hazard detection timestamps and status.
- Repair/ticket timestamps and closure evidence.

Record source, license, date range, missingness, spatial resolution, and known reporting bias.

### 3. Evaluate detection separately from risk ranking
For computer vision:
- Per-class precision, recall, F1.
- Confusion matrix.
- False positives per camera-hour.
- Detection latency.
- Performance by day/night, rain, camera angle, and congestion.
- Calibration of confidence scores.

For risk ranking:
- Precision@K for high-risk locations.
- Recall of severe-crash locations within top K.
- Calibration if output is interpreted probabilistically.
- Temporal and geographic holdout validation.
- Comparison with simple baselines.

### 4. Evaluate operational impact
For a shadow pilot, measure:
- Detection-to-review time.
- Review-to-ticket time.
- Agency acknowledgement time.
- Ticket closure time.
- Reopened/incorrect tickets.
- False alert burden.
- Risk score stability and operator override rate.

For safety impact, use a pre-defined evaluation design and suitable comparison locations. Account for regression to the mean, exposure changes, seasonality, and reporting changes. A before/after reduction alone does not establish causation.

## Required model governance
- Version the formula and coefficients.
- Log score inputs and model version for each decision.
- Keep human review for consequential actions.
- Track overrides and reasons.
- Recalibrate periodically using approved data.
- Publish known limitations and subgroup performance.
