import type {
  AgencyName,
  AlertLanguage,
  CorridorKpis,
  EvaluatedHazard,
  HazardRecord,
  HazardType,
  LightingCondition,
  ParsedHazardDraft,
  RiskBand,
  SimulationState,
} from '../types/hazard';

export const LIGHTING_MULTIPLIERS: Record<LightingCondition, number> = {
  Daylight: 1.0,
  Dusk: 1.15,
  'Night/Unlit': 1.35,
};

export const MONSOON_MULTIPLIER = 1.25;
export const RISK_FORMULA_SCALE = 4;
export const PEAK_EVENING_VRU_BOOST = 0.25;
export const MAX_VRU_EXPOSURE = 2.5;
export const TARGET_REDUCTION_RATE = 0.25;

export function getLightingMultiplier(condition: LightingCondition): number {
  return LIGHTING_MULTIPLIERS[condition];
}

export function getMonsoonMultiplier(monsoonActive: boolean): number {
  return monsoonActive ? MONSOON_MULTIPLIER : 1.0;
}

export function getRiskBand(score: number): RiskBand {
  if (score >= 70) return 'Critical';
  if (score >= 40) return 'Moderate';
  return 'Low';
}

export function getEffectiveLighting(
  baseLighting: LightingCondition,
  peakEveningTraffic: boolean
): LightingCondition {
  if (!peakEveningTraffic) return baseLighting;
  if (baseLighting === 'Daylight') return 'Dusk';
  return 'Night/Unlit';
}

export function getEffectiveVruExposure(
  baseVru: number,
  peakEveningTraffic: boolean
): number {
  const adjusted = peakEveningTraffic ? baseVru + PEAK_EVENING_VRU_BOOST : baseVru;
  return Number(Math.min(MAX_VRU_EXPOSURE, Math.max(1.0, adjusted)).toFixed(2));
}

export function computeRiskScoreValue(
  severity: number,
  vruExposure: number,
  lightingCondition: LightingCondition,
  monsoonActive: boolean
): {
  lighting_multiplier: number;
  monsoon_multiplier: number;
  condition_multiplier: number;
  raw_score: number;
  risk_score: number;
  risk_band: RiskBand;
} {
  const clampedSeverity = Math.min(10, Math.max(1, severity));
  const clampedVru = Math.min(MAX_VRU_EXPOSURE, Math.max(1.0, vruExposure));
  const lighting_multiplier = getLightingMultiplier(lightingCondition);
  const monsoon_multiplier = getMonsoonMultiplier(monsoonActive);
  const condition_multiplier = Number((lighting_multiplier * monsoon_multiplier).toFixed(4));
  const raw_score = Number(
    (clampedSeverity * clampedVru * condition_multiplier * RISK_FORMULA_SCALE).toFixed(1)
  );
  const risk_score = Math.min(100, Math.round(clampedSeverity * clampedVru * condition_multiplier * RISK_FORMULA_SCALE));

  return {
    lighting_multiplier,
    monsoon_multiplier,
    condition_multiplier,
    raw_score,
    risk_score,
    risk_band: getRiskBand(risk_score),
  };
}

export function getAgencyAssignment(hazardType: HazardType): {
  agency: AgencyName;
  unit: string;
  slaHours: number;
} {
  switch (hazardType) {
    case 'Wrong-Side 2W':
      return {
        agency: 'Traffic Police',
        unit: 'BTP Enforcement & ANPR Unit',
        slaHours: 4,
      };
    case 'Broken Streetlight':
      return {
        agency: 'BESCOM/Lighting',
        unit: 'BESCOM Streetlight Maintenance Cell',
        slaHours: 12,
      };
    case 'Pothole':
      return {
        agency: 'PWD',
        unit: 'PWD / BBMP Road Infrastructure',
        slaHours: 24,
      };
    case 'Unmarked Speed Breaker':
      return {
        agency: 'PWD',
        unit: 'PWD Road Safety & Signage Division',
        slaHours: 18,
      };
    case 'Waterlogging':
      return {
        agency: 'PWD',
        unit: 'PWD / Storm Water Drain Rapid Response',
        slaHours: 8,
      };
    case 'Obscured Crossing':
      return {
        agency: 'PWD',
        unit: 'PWD Urban Mobility & BTP Joint Cell',
        slaHours: 16,
      };
  }
}

export function evaluateHazard(
  hazard: HazardRecord,
  simulation: Pick<SimulationState, 'simulateMonsoon' | 'peakEveningTraffic'>
): EvaluatedHazard {
  const baseline = computeRiskScoreValue(
    hazard.severity,
    hazard.vru_exposure,
    hazard.lighting_condition,
    hazard.monsoon_active
  );

  const effective_lighting = getEffectiveLighting(
    hazard.lighting_condition,
    simulation.peakEveningTraffic
  );
  const effective_vru_exposure = getEffectiveVruExposure(
    hazard.vru_exposure,
    simulation.peakEveningTraffic
  );
  const effective_monsoon = simulation.simulateMonsoon ? true : hazard.monsoon_active;

  const simulated = computeRiskScoreValue(
    hazard.severity,
    effective_vru_exposure,
    effective_lighting,
    effective_monsoon
  );

  const assignment = getAgencyAssignment(hazard.hazard_type);

  // Conservative annual crash exposure estimate per hazard zone proportional to risk score
  const estimated_annual_crashes = Number(((simulated.risk_score / 100) * 6.4).toFixed(1));

  return {
    ...hazard,
    effective_vru_exposure,
    effective_lighting,
    effective_monsoon,
    lighting_multiplier: simulated.lighting_multiplier,
    monsoon_multiplier: simulated.monsoon_multiplier,
    condition_multiplier: simulated.condition_multiplier,
    raw_score: simulated.raw_score,
    risk_score: simulated.risk_score,
    baseline_score: baseline.risk_score,
    score_delta: simulated.risk_score - baseline.risk_score,
    risk_band: simulated.risk_band,
    assigned_agency: assignment.agency,
    agency_unit: assignment.unit,
    recommended_sla_hours: simulated.risk_score >= 70 ? Math.max(2, Math.round(assignment.slaHours * 0.5)) : assignment.slaHours,
    estimated_annual_crashes,
  };
}

export function evaluateAndRankHazards(
  hazards: HazardRecord[],
  simulation: Pick<SimulationState, 'simulateMonsoon' | 'peakEveningTraffic'>
): EvaluatedHazard[] {
  return hazards
    .map((hazard) => evaluateHazard(hazard, simulation))
    .sort((a, b) => {
      if (b.risk_score !== a.risk_score) return b.risk_score - a.risk_score;
      if (b.severity !== a.severity) return b.severity - a.severity;
      return a.location_name.localeCompare(b.location_name);
    });
}

export function filterEvaluatedHazards(
  evaluated: EvaluatedHazard[],
  simulation: SimulationState
): EvaluatedHazard[] {
  const query = simulation.searchQuery.trim().toLowerCase();
  return evaluated.filter((h) => {
    if (!simulation.includeResolved && h.status === 'Resolved') return false;
    if (simulation.hazardTypeFilter !== 'All' && h.hazard_type !== simulation.hazardTypeFilter) {
      return false;
    }
    if (query.length > 0) {
      const hay = `${h.id} ${h.location_name} ${h.corridor_sector} ${h.hazard_type} ${h.assigned_agency}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function computeCorridorKpis(evaluated: EvaluatedHazard[]): CorridorKpis {
  const active = evaluated.filter((h) => h.status !== 'Resolved');
  const resolvedCount = evaluated.filter((h) => h.status === 'Resolved').length;
  const dispatchedCount = evaluated.filter((h) => h.status === 'Dispatched').length;

  const criticalBlackspots = active.filter((h) => h.risk_score >= 70).length;
  const moderateCount = active.filter((h) => h.risk_score >= 40 && h.risk_score < 70).length;
  const lowCount = active.filter((h) => h.risk_score < 40).length;

  const averageRiskScore =
    active.length === 0
      ? 0
      : Math.round(active.reduce((sum, h) => sum + h.risk_score, 0) / active.length);

  const baselineAverageRiskScore =
    active.length === 0
      ? 0
      : Math.round(active.reduce((sum, h) => sum + h.baseline_score, 0) / active.length);

  const totalAnnualCrashes = active.reduce((sum, h) => sum + h.estimated_annual_crashes, 0);
  const estimatedCrashesPrevented = Number((totalAnnualCrashes * TARGET_REDUCTION_RATE).toFixed(1));
  // Indian urban arterial fatality-to-crash ratio ~0.16 on high-VRU blackspots
  const estimatedLivesSaved = Number((estimatedCrashesPrevented * 0.16).toFixed(1));

  return {
    totalActiveHazards: active.length,
    totalDetectedHazards: evaluated.length,
    resolvedCount,
    dispatchedCount,
    criticalBlackspots,
    moderateCount,
    lowCount,
    averageRiskScore,
    baselineAverageRiskScore,
    estimatedCrashesPrevented,
    estimatedLivesSaved,
  };
}

export function buildTicketId(hazard: Pick<HazardRecord, 'id' | 'ticket_id'>): string {
  if (hazard.ticket_id) return hazard.ticket_id;
  const digits = hazard.id.replace(/[^0-9]/g, '');
  const suffix = digits ? digits.slice(-4).padStart(4, '0') : hazard.id.replace(/[^0-9A-Za-z]/g, '').slice(-4).padStart(4, '0');
  return `BH-BLR-2026-${suffix}`;
}

export function generateCitizenAlert(
  hazard: EvaluatedHazard,
  language: AlertLanguage
): string {
  const weatherNoteEn = hazard.effective_monsoon ? ' Wet road / waterlogging advisory active.' : '';
  const weatherNoteHi = hazard.effective_monsoon ? ' सड़क पर फिसलन / जलभराव की चेतावनी लागू है।' : '';
  const weatherNoteKn = hazard.effective_monsoon ? ' ಮಳೆಯಿಂದ ರಸ್ತೆ ಜಾರಿಕೆ / ನೀರು ನಿಂತಿರುವ ಎಚ್ಚರಿಕೆ ಇದೆ.' : '';

  const typeHi: Record<HazardType, string> = {
    Pothole: 'गहरा गड्ढा',
    'Wrong-Side 2W': 'गलत दिशा में दोपहिया वाहन',
    'Unmarked Speed Breaker': 'बिना निशान वाला स्पीड ब्रेकर',
    Waterlogging: 'जलभराव',
    'Broken Streetlight': 'खराब स्ट्रीटलाइट / अंधेरा क्षेत्र',
    'Obscured Crossing': 'अस्पष्ट पैदल क्रॉसिंग',
  };

  const typeKn: Record<HazardType, string> = {
    Pothole: 'ರಸ್ತೆ ಗುಂಡಿ',
    'Wrong-Side 2W': 'ವಿರುದ್ಧ ದಿಕ್ಕಿನ ದ್ವಿಚಕ್ರ ವಾಹನ',
    'Unmarked Speed Breaker': 'ಗುರುತಿಲ್ಲದ ವೇಗ ತಡೆ',
    Waterlogging: 'ರಸ್ತೆಯಲ್ಲಿ ನೀರು ನಿಂತಿದೆ',
    'Broken Streetlight': 'ಬೀದಿ ದೀಪ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತಿಲ್ಲ',
    'Obscured Crossing': 'ಸ್ಪಷ್ಟವಲ್ಲದ ಪಾದಚಾರಿ ಕ್ರಾಸಿಂಗ್',
  };

  if (language === 'hi') {
    return `[यातायात सुरक्षा अलर्ट] ${hazard.location_name} (${hazard.corridor_sector}) पर ${typeHi[hazard.hazard_type]} दर्ज किया गया है। जोखिम स्कोर: ${hazard.risk_score}/100 (${hazard.risk_band === 'Critical' ? 'गंभीर' : hazard.risk_band === 'Moderate' ? 'मध्यम' : 'कम'})।${weatherNoteHi} कृपया गति धीमी रखें और दोपहिया/पैदल यात्रियों से सुरक्षित दूरी बनाए रखें। कार्य सौंपा गया: ${hazard.assigned_agency}।`;
  }

  if (language === 'kn') {
    return `[ಸಂಚಾರ ಸುರಕ್ಷತಾ ಎಚ್ಚರಿಕೆ] ${hazard.location_name} (${hazard.corridor_sector}) ಬಳಿ ${typeKn[hazard.hazard_type]} ಪತ್ತೆಯಾಗಿದೆ. ಅಪಾಯದ ಅಂಕ: ${hazard.risk_score}/100 (${hazard.risk_band === 'Critical' ? 'ತೀವ್ರ' : hazard.risk_band === 'Moderate' ? 'ಮಧ್ಯಮ' : 'ಕಡಿಮೆ'}).${weatherNoteKn} ದಯವಿಟ್ಟು ವೇಗವನ್ನು ಕಡಿಮೆ ಮಾಡಿ ಮತ್ತು ದ್ವಿಚಕ್ರ/ಪಾದಚಾರಿಗಳಿಗೆ ಸುರಕ್ಷಿತ ಅಂತರ ಕಾಯ್ದುಕೊಳ್ಳಿ. ಹೊಣೆಗಾರಿಕೆ: ${hazard.assigned_agency}.`;
  }

  return `[Road Safety Alert] ${hazard.hazard_type} detected at ${hazard.location_name} (${hazard.corridor_sector}). Risk Score: ${hazard.risk_score}/100 (${hazard.risk_band}).${weatherNoteEn} Slow down and watch for two-wheelers and pedestrians. Assigned: ${hazard.assigned_agency} (${buildTicketId(hazard)}).`;
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  // Guard against spreadsheet formula injection
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildHazardsCsv(hazards: EvaluatedHazard[]): string {
  const headers = [
    'Ticket ID',
    'Hazard ID',
    'Location',
    'Corridor Sector',
    'Hazard Type',
    'Risk Score',
    'Risk Band',
    'Severity',
    'Effective VRU Exposure',
    'Effective Lighting',
    'Monsoon Active',
    'Condition Multiplier',
    'Assigned Agency',
    'SLA Hours',
    'Latitude',
    'Longitude',
    'Status',
    'Timestamp',
  ];

  const rows = hazards.map((h) => [
    buildTicketId(h),
    h.id,
    h.location_name,
    h.corridor_sector,
    h.hazard_type,
    h.risk_score,
    h.risk_band,
    h.severity,
    h.effective_vru_exposure,
    h.effective_lighting,
    h.effective_monsoon ? 'Yes' : 'No',
    h.condition_multiplier,
    h.assigned_agency,
    h.recommended_sla_hours,
    h.lat.toFixed(5),
    h.lng.toFixed(5),
    h.status,
    h.timestamp,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

const KNOWN_LANDMARKS: Array<{
  keyword: string;
  location_name: string;
  corridor_sector: string;
  lat: number;
  lng: number;
}> = [
  { keyword: 'hebbal', location_name: 'Hebbal Flyover Service Merge', corridor_sector: 'North ORR · Hebbal', lat: 13.0352, lng: 77.5964 },
  { keyword: 'nagavara', location_name: 'Nagavara Outer Ring Junction', corridor_sector: 'North ORR · Nagavara', lat: 13.0449, lng: 77.6194 },
  { keyword: 'manyata', location_name: 'Manyata Tech Park Entry Ramp', corridor_sector: 'North ORR · Nagavara', lat: 13.0478, lng: 77.6211 },
  { keyword: 'kalyan', location_name: 'Kalyan Nagar Ring Road Turn', corridor_sector: 'North-East ORR · Kalyan Nagar', lat: 13.0211, lng: 77.6475 },
  { keyword: 'hennur', location_name: 'Hennur Cross Underpass', corridor_sector: 'North-East ORR · Kalyan Nagar', lat: 13.0294, lng: 77.6388 },
  { keyword: 'kr puram', location_name: 'KR Puram Cable Bridge Merge', corridor_sector: 'East ORR · KR Puram', lat: 13.0018, lng: 77.6828 },
  { keyword: 'tin factory', location_name: 'Tin Factory Bus Bay Merge', corridor_sector: 'East ORR · KR Puram', lat: 12.9968, lng: 77.6691 },
  { keyword: 'marathahalli', location_name: 'Marathahalli Bridge Approach', corridor_sector: 'Central ORR · Marathahalli', lat: 12.9574, lng: 77.7005 },
  { keyword: 'mahadevapura', location_name: 'Mahadevapura Ring Road Stretch', corridor_sector: 'Central ORR · Mahadevapura', lat: 12.9848, lng: 77.6941 },
  { keyword: 'bellandur', location_name: 'Bellandur Junction Service Rd', corridor_sector: 'South-East ORR · Bellandur', lat: 12.9282, lng: 77.6754 },
  { keyword: 'iblur', location_name: 'Iblur Signal Flyover Merge', corridor_sector: 'South ORR · Agara', lat: 12.9218, lng: 77.6641 },
  { keyword: 'silk board', location_name: 'Silk Board Junction Approach', corridor_sector: 'South ORR · Silk Board', lat: 12.9182, lng: 77.6249 },
  { keyword: 'agara', location_name: 'Agara Lake Service Corridor', corridor_sector: 'South ORR · Agara', lat: 12.9222, lng: 77.6451 },
  { keyword: 'hsr', location_name: 'HSR Layout 14th Main Merge', corridor_sector: 'South ORR · HSR', lat: 12.9168, lng: 77.6385 },
];

/**
 * Deterministic zero-API-key parser used by the local rule engine mode.
 * Maps plain-text road hazard reports into structured Bengaluru corridor drafts.
 */
export function parseDescriptionLocally(description: string): ParsedHazardDraft {
  const lower = description.toLowerCase();

  let hazard_type: HazardType = 'Pothole';
  if (/wrong[\s-]?side|counter[\s-]?flow|opposite lane/.test(lower)) {
    hazard_type = 'Wrong-Side 2W';
  } else if (/speed\s?breaker|hump|bump|rumble/.test(lower)) {
    hazard_type = 'Unmarked Speed Breaker';
  } else if (/water\s?log|flood|puddle|standing water|submerged|drain/.test(lower)) {
    hazard_type = 'Waterlogging';
  } else if (/street\s?light|lamp|dark|unlit|blackout|pole out/.test(lower)) {
    hazard_type = 'Broken Streetlight';
  } else if (/crossing|pedestrian|zebra|obscured|blind spot|jaywalk/.test(lower)) {
    hazard_type = 'Obscured Crossing';
  }

  let lighting_condition: LightingCondition = 'Daylight';
  if (/night|unlit|dark|midnight|late evening|10 pm|9 pm|8 pm/.test(lower)) {
    lighting_condition = 'Night/Unlit';
  } else if (/dusk|evening|sunset|twilight|dawn|dim/.test(lower)) {
    lighting_condition = 'Dusk';
  }

  const monsoon_active = /rain|monsoon|wet|waterlog|flood|storm|slick|slippery/.test(lower);

  let severity = 6;
  if (/severe|deep|massive|fatal|critical|huge|dangerous|major|crash/.test(lower)) {
    severity = 8;
  } else if (/high|fast|heavy|unmarked|blind/.test(lower)) {
    severity = 7;
  } else if (/minor|small|slight|shallow|low/.test(lower)) {
    severity = 4;
  }

  let vru_exposure = 1.6;
  if (/heavy|dense|crowded|peak|bus stop|metro|school|pedestrian|two[\s-]?wheeler|2w|scooter|bike/.test(lower)) {
    vru_exposure = 2.2;
  } else if (/moderate|commuter|service road/.test(lower)) {
    vru_exposure = 1.8;
  } else if (/empty|sparse|light/.test(lower)) {
    vru_exposure = 1.2;
  }

  const matchedLandmark = KNOWN_LANDMARKS.find((l) => lower.includes(l.keyword));
  const location = matchedLandmark ?? {
    location_name: 'ORR Corridor Field Segment',
    corridor_sector: 'Central ORR · Marathahalli',
    lat: 12.9612,
    lng: 77.6982,
  };

  return {
    location_name: location.location_name,
    corridor_sector: location.corridor_sector,
    lat: location.lat,
    lng: location.lng,
    hazard_type,
    severity,
    vru_exposure,
    lighting_condition,
    monsoon_active,
    notes: description.trim() || `Parsed ${hazard_type} event along ${location.location_name}.`,
    analysis_source: 'local-parser',
    confidence: 0.78,
  };
}
