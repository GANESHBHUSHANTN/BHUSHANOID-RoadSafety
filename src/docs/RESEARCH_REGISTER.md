# Research register

This file tracks claims that require external evidence before use in a technical report, pitch, paper, or public README.

## Evidence status legend
- **Project-provided:** Appears in the supplied idea submission or pitch deck.
- **Code-derived:** Directly evidenced in the source repository.
- **Externally verified:** Supported by a cited external source with date and method.
- **Assumption:** A proposed value or interpretation without sufficient evidence.
- **To validate:** Requires data, testing, or stakeholder confirmation.

## Claims register

| Claim / topic | Current status | Evidence needed |
|---|---|---|
| National annual road-death totals | Project-provided; verify exact MoRTH report year/table | Exact MoRTH report, table/page, URL, publication year |
| Two-wheeler and pedestrian fatality burden | Project-provided; verify definitions and geography | MoRTH category tables; urban/semi-urban breakdown if available |
| Evening and monsoon risk increase | Project-provided hypothesis | Bengaluru crash data joined with time, weather, and exposure |
| Six hazard categories | Code-derived taxonomy | Product scope decision and empirical coverage |
| Risk multipliers | Code-derived constants | Calibration dataset and sensitivity analysis |
| 6.4 annual crashes per hazard-zone scale | Assumption in code | Derivation and external/local calibration |
| 25% target reduction | Project-provided target / code coefficient | Pilot design, evidence base, feasibility assessment |
| 0.16 fatality-to-crash ratio | Assumption in code | Local severity distribution and defined denominator |
| RTSP/CCTV deployment feasibility | Intended architecture | Authorized feed access, protocol test, network and privacy assessment |
| Agency assignment and SLA | Code-derived recommendation | Written jurisdiction and SLA confirmation |
| 20–30% severe crash reduction target | Project-provided pilot target | Baseline, comparator, statistical power, evaluation protocol |

## Research questions

### Road safety epidemiology
1. What are the latest available MoRTH road-accident statistics, and what year do they describe?
2. How are road-user categories and injury severity defined in the source tables?
3. What data are available at city, district, road-segment, and time-of-day level?
4. What are the known under-reporting and geocoding limitations?

### Computer vision
1. What publicly licensed datasets cover potholes, waterlogging, unmarked speed breakers, wrong-way traffic, streetlights, and pedestrian crossings in Indian conditions?
2. Which classes require object detection, segmentation, tracking, optical flow, or rule-based scene interpretation?
3. What is the false-positive burden under rain, glare, occlusion, and low-light conditions?
4. Can edge inference meet the required camera throughput and latency?

### Risk methodology
1. Is the score intended to predict crashes, rank hazards, or prioritize municipal response?
2. Which outcome labels and exposure denominators are available?
3. How should spatial and temporal leakage be prevented?
4. Which baseline models should be compared with the hand-designed score?

### Deployment and governance
1. Which authority owns each road asset and hazard class in the pilot geography?
2. What CCTV access permissions and retention conditions apply?
3. Which municipal ticketing APIs or workflows are available and authorized?
4. What human approval is required before enforcement or dispatch?

## Citation protocol

For every external claim, record:
- Authoring organization or authors.
- Exact report/paper title.
- Publication date and data period.
- URL or DOI.
- Relevant page/table/figure.
- Date accessed.
- Exact claim supported.
- Any caveat or limitation.

Do not cite a search-result snippet as the sole evidence for a material safety claim.
