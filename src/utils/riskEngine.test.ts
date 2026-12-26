import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHazardsCsv,
  buildTicketId,
  computeCorridorKpis,
  computeRiskScoreValue,
  evaluateAndRankHazards,
  filterEvaluatedHazards,
  generateCitizenAlert,
  getAgencyAssignment,
  parseDescriptionLocally,
} from './riskEngine';
import { SAMPLE_HAZARDS } from '../data/sampleHazards';

test('computeRiskScoreValue applies exact BHUSHANOID formula', () => {
  // severity 7 * vru 2.0 * Daylight (1.0) * dry (1.0) * 4 = 56
  const daylightDry = computeRiskScoreValue(7, 2.0, 'Daylight', false);
  assert.equal(daylightDry.condition_multiplier, 1.0);
  assert.equal(daylightDry.risk_score, 56);
  assert.equal(daylightDry.risk_band, 'Moderate');

  // Night/Unlit (1.35x) only: 6 * 1.5 * 1.35 * 4 = 48.6 -> round 49
  const nightOnly = computeRiskScoreValue(6, 1.5, 'Night/Unlit', false);
  assert.equal(nightOnly.lighting_multiplier, 1.35);
  assert.equal(nightOnly.monsoon_multiplier, 1.0);
  assert.equal(nightOnly.risk_score, 49);

  // Monsoon (1.25x) + Night/Unlit (1.35x) = 1.6875x: 8 * 1.5 * 1.6875 * 4 = 81
  const nightMonsoon = computeRiskScoreValue(8, 1.5, 'Night/Unlit', true);
  assert.equal(nightMonsoon.condition_multiplier, 1.6875);
  assert.equal(nightMonsoon.risk_score, 81);
  assert.equal(nightMonsoon.risk_band, 'Critical');

  // Capped strictly at 100
  const capped = computeRiskScoreValue(10, 2.5, 'Night/Unlit', true);
  assert.equal(capped.risk_score, 100);
  assert.equal(capped.risk_band, 'Critical');

  // Low risk band [0-39]
  const low = computeRiskScoreValue(4, 1.3, 'Daylight', false);
  assert.equal(low.risk_score, 21);
  assert.equal(low.risk_band, 'Low');
});

test('scenario toggles recalculate and increase corridor risk', () => {
  const baseline = evaluateAndRankHazards(SAMPLE_HAZARDS, {
    simulateMonsoon: false,
    peakEveningTraffic: false,
  });
  const monsoonAndPeak = evaluateAndRankHazards(SAMPLE_HAZARDS, {
    simulateMonsoon: true,
    peakEveningTraffic: true,
  });

  // Strict descending sort by risk_score
  for (let i = 1; i < baseline.length; i++) {
    assert.ok(baseline[i - 1].risk_score >= baseline[i].risk_score);
  }

  const baseKpi = computeCorridorKpis(baseline);
  const simKpi = computeCorridorKpis(monsoonAndPeak);

  assert.equal(baseKpi.totalDetectedHazards, 18);
  assert.equal(baseKpi.totalActiveHazards, 17); // 1 Resolved in sample data
  assert.ok(simKpi.averageRiskScore > baseKpi.averageRiskScore);
  assert.ok(simKpi.criticalBlackspots >= baseKpi.criticalBlackspots);
  assert.ok(simKpi.estimatedCrashesPrevented > baseKpi.estimatedCrashesPrevented);
});

test('agency mapping matches municipal jurisdictions', () => {
  assert.equal(getAgencyAssignment('Pothole').agency, 'PWD');
  assert.equal(getAgencyAssignment('Unmarked Speed Breaker').agency, 'PWD');
  assert.equal(getAgencyAssignment('Waterlogging').agency, 'PWD');
  assert.equal(getAgencyAssignment('Wrong-Side 2W').agency, 'Traffic Police');
  assert.equal(getAgencyAssignment('Broken Streetlight').agency, 'BESCOM/Lighting');
});

test('filterEvaluatedHazards filters by hazard type and resolved state', () => {
  const evaluated = evaluateAndRankHazards(SAMPLE_HAZARDS, {
    simulateMonsoon: false,
    peakEveningTraffic: false,
  });
  const potholesOnly = filterEvaluatedHazards(evaluated, {
    simulateMonsoon: false,
    peakEveningTraffic: false,
    hazardTypeFilter: 'Pothole',
    includeResolved: false,
    searchQuery: '',
  });
  assert.ok(potholesOnly.every((h) => h.hazard_type === 'Pothole' && h.status !== 'Resolved'));
  assert.equal(potholesOnly.length, 3); // HZ-104, HZ-107, HZ-113 (HZ-115 is Resolved)

  const withResolved = filterEvaluatedHazards(evaluated, {
    simulateMonsoon: false,
    peakEveningTraffic: false,
    hazardTypeFilter: 'Pothole',
    includeResolved: true,
    searchQuery: '',
  });
  assert.equal(withResolved.length, 4);
});

test('multilingual alerts and CSV export format correctly', () => {
  const evaluated = evaluateAndRankHazards(SAMPLE_HAZARDS, {
    simulateMonsoon: false,
    peakEveningTraffic: false,
  });
  const top = evaluated[0];
  assert.match(buildTicketId(top), /^BH-BLR-2026-\d{4}$/);
  assert.ok(generateCitizenAlert(top, 'en').includes(top.location_name));
  assert.ok(generateCitizenAlert(top, 'hi').includes('यातायात सुरक्षा अलर्ट'));
  assert.ok(generateCitizenAlert(top, 'kn').includes('ಸಂಚಾರ ಸುರಕ್ಷತಾ ಎಚ್ಚರಿಕೆ'));

  const csv = buildHazardsCsv([top]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Ticket ID,Hazard ID,Location'));
});

test('parseDescriptionLocally identifies hazard type, landmark, lighting and monsoon', () => {
  const parsed = parseDescriptionLocally(
    'Deep waterlogged pothole near Hebbal flyover underpass at night in heavy rain with dense two-wheeler traffic'
  );
  assert.equal(parsed.location_name, 'Hebbal Flyover Service Merge');
  assert.equal(parsed.lighting_condition, 'Night/Unlit');
  assert.equal(parsed.monsoon_active, true);
  assert.equal(parsed.vru_exposure, 2.2);
  assert.equal(parsed.severity, 8);
});
