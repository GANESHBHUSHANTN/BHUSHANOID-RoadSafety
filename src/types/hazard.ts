export type HazardType =
  | 'Pothole'
  | 'Wrong-Side 2W'
  | 'Unmarked Speed Breaker'
  | 'Waterlogging'
  | 'Broken Streetlight'
  | 'Obscured Crossing';

export type LightingCondition = 'Daylight' | 'Dusk' | 'Night/Unlit';

export type HazardStatus = 'Open' | 'Dispatched' | 'Resolved';

export type RiskBand = 'Low' | 'Moderate' | 'Critical';

export type AgencyName = 'PWD' | 'Traffic Police' | 'BESCOM/Lighting';

export type AlertLanguage = 'en' | 'hi' | 'kn';

export type CorridorViewTab = 'operations' | 'twin3d' | 'ai-suite' | 'records' | 'model';

export type AiSuiteSubTab = 'ingestion' | 'decide' | 'transcribe' | 'svg' | 'video' | 'chat';

export interface HazardRecord {
  id: string;
  location_name: string;
  corridor_sector: string;
  lat: number;
  lng: number;
  hazard_type: HazardType;
  severity: number; // 1–10
  vru_exposure: number; // 1.0–2.5
  lighting_condition: LightingCondition;
  monsoon_active: boolean;
  timestamp: string;
  status: HazardStatus;
  source: 'Camera Node' | 'Dashcam AI' | 'Field Report' | 'Manual Ingestion';
  notes: string;
  ticket_id?: string;
}

export interface SimulationState {
  simulateMonsoon: boolean;
  peakEveningTraffic: boolean;
  hazardTypeFilter: 'All' | HazardType;
  includeResolved: boolean;
  searchQuery: string;
}

export interface EvaluatedHazard extends HazardRecord {
  effective_vru_exposure: number;
  effective_lighting: LightingCondition;
  effective_monsoon: boolean;
  lighting_multiplier: number;
  monsoon_multiplier: number;
  condition_multiplier: number;
  raw_score: number;
  risk_score: number;
  baseline_score: number;
  score_delta: number;
  risk_band: RiskBand;
  assigned_agency: AgencyName;
  agency_unit: string;
  recommended_sla_hours: number;
  estimated_annual_crashes: number;
}

export interface CorridorKpis {
  totalActiveHazards: number;
  totalDetectedHazards: number;
  resolvedCount: number;
  dispatchedCount: number;
  criticalBlackspots: number;
  moderateCount: number;
  lowCount: number;
  averageRiskScore: number;
  baselineAverageRiskScore: number;
  estimatedCrashesPrevented: number;
  estimatedLivesSaved: number;
}

export interface ParsedHazardDraft {
  location_name: string;
  corridor_sector: string;
  lat: number;
  lng: number;
  hazard_type: HazardType;
  severity: number;
  vru_exposure: number;
  lighting_condition: LightingCondition;
  monsoon_active: boolean;
  notes: string;
  analysis_source: 'gemini-helium' | 'local-parser';
  confidence?: number;
}

export const HAZARD_TYPES: HazardType[] = [
  'Pothole',
  'Wrong-Side 2W',
  'Unmarked Speed Breaker',
  'Waterlogging',
  'Broken Streetlight',
  'Obscured Crossing',
];

export const LIGHTING_CONDITIONS: LightingCondition[] = [
  'Daylight',
  'Dusk',
  'Night/Unlit',
];
