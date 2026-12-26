import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Camera, Download, LogIn, LogOut } from 'lucide-react';
import { ActionQueue } from './components/ActionQueue';
import { CloudRecordsPanel } from './components/CloudRecordsPanel';
import { CommandChatPanel } from './components/CommandChatPanel';
import { Corridor3DView } from './components/Corridor3DView';
import { CorridorMap } from './components/CorridorMap';
import { DecidePanel } from './components/DecidePanel';
import { IngestionPanel } from './components/IngestionPanel';
import { KpiBar } from './components/KpiBar';
import { RiskBreakdownPanel } from './components/RiskBreakdownPanel';
import { RiskModelView } from './components/RiskModelView';
import { ScenarioToolbar } from './components/ScenarioToolbar';
import { SvgLayersPanel } from './components/SvgLayersPanel';
import { TicketModal } from './components/TicketModal';
import { TranscribePanel } from './components/TranscribePanel';
import { VideoSimPanel } from './components/VideoSimPanel';
import { SAMPLE_HAZARDS, SIMULATED_DASHCAM_EVENTS } from './data/sampleHazards';
import { auth, authFetch, logOut, signInWithGoogle, upsertUserProfile } from './lib/firebase';
import type {
  AiSuiteSubTab,
  CorridorViewTab,
  EvaluatedHazard,
  HazardRecord,
  HazardStatus,
  SimulationState,
} from './types/hazard';
import {
  buildHazardsCsv,
  buildTicketId,
  computeCorridorKpis,
  evaluateAndRankHazards,
  filterEvaluatedHazards,
} from './utils/riskEngine';

const STORAGE_KEY = 'bhushanoid_hazards_v1';

function loadInitialHazards(): HazardRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SAMPLE_HAZARDS;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as HazardRecord[];
    }
  } catch {
    // Fallback cleanly to built-in sample dataset
  }
  return SAMPLE_HAZARDS;
}

const DEFAULT_SIMULATION: SimulationState = {
  simulateMonsoon: false,
  peakEveningTraffic: false,
  hazardTypeFilter: 'All',
  includeResolved: false,
  searchQuery: '',
};

const NAV_TABS: Array<{ id: CorridorViewTab; label: string }> = [
  { id: 'operations', label: 'Operations' },
  { id: 'twin3d', label: '3D Twin' },
  { id: 'ai-suite', label: 'AI Suite' },
  { id: 'records', label: 'Records' },
  { id: 'model', label: 'Risk Model' },
];

const AI_SUB_TABS: Array<{ id: AiSuiteSubTab; label: string }> = [
  { id: 'ingestion', label: 'Ingestion' },
  { id: 'decide', label: 'Decide Triage' },
  { id: 'transcribe', label: 'Transcribe' },
  { id: 'svg', label: 'SVG Layers' },
  { id: 'video', label: 'Video Sim' },
  { id: 'chat', label: 'Command Chat' },
];

export default function App() {
  const [hazards, setHazards] = useState<HazardRecord[]>(loadInitialHazards);
  const [activeTab, setActiveTab] = useState<CorridorViewTab>('operations');
  const [aiSubTab, setAiSubTab] = useState<AiSuiteSubTab>('ingestion');
  const [triageSeedText, setTriageSeedText] = useState<string>('');
  const [user, setUser] = useState<User | null>(null);
  const [simulation, setSimulation] = useState<SimulationState>(DEFAULT_SIMULATION);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ticketHazardId, setTicketHazardId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const dashcamIndexRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        void upsertUserProfile(u).catch(() => {
          // Handled via structured error log if rules reject
        });
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(hazards));
    } catch {
      // Ignore quota errors inside restricted frames
    }
  }, [hazards]);

  useEffect(() => {
    let active = true;
    fetch('/api/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { geminiVisionConfigured?: boolean } | null) => {
        if (active && data && typeof data.geminiVisionConfigured === 'boolean') {
          setGeminiConfigured(data.geminiVisionConfigured);
        } else if (active) {
          setGeminiConfigured(false);
        }
      })
      .catch(() => {
        if (active) setGeminiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const showNotice = (message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 4500);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const evaluatedAll = useMemo(
    () =>
      evaluateAndRankHazards(hazards, {
        simulateMonsoon: simulation.simulateMonsoon,
        peakEveningTraffic: simulation.peakEveningTraffic,
      }),
    [hazards, simulation.simulateMonsoon, simulation.peakEveningTraffic]
  );

  const filteredHazards = useMemo(
    () => filterEvaluatedHazards(evaluatedAll, simulation),
    [evaluatedAll, simulation]
  );

  const kpis = useMemo(() => computeCorridorKpis(evaluatedAll), [evaluatedAll]);

  // Keep a valid pin selected by default so evaluators see the risk breakdown immediately
  const effectiveSelectedId = useMemo(() => {
    if (selectedId && evaluatedAll.some((h) => h.id === selectedId)) {
      return selectedId;
    }
    return filteredHazards[0]?.id ?? evaluatedAll[0]?.id ?? null;
  }, [selectedId, evaluatedAll, filteredHazards]);

  const selectedHazard: EvaluatedHazard | null = useMemo(
    () => evaluatedAll.find((h) => h.id === effectiveSelectedId) ?? null,
    [evaluatedAll, effectiveSelectedId]
  );

  const ticketHazard: EvaluatedHazard | null = useMemo(
    () => (ticketHazardId ? evaluatedAll.find((h) => h.id === ticketHazardId) ?? null : null),
    [evaluatedAll, ticketHazardId]
  );

  const nextHazardId = (existing: HazardRecord[]): string => {
    const maxNum = existing.reduce((max, h) => {
      const m = /HZ-(\d+)/.exec(h.id);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 118);
    return `HZ-${maxNum + 1}`;
  };

  const handleAddHazard = (
    draft: Omit<HazardRecord, 'id' | 'timestamp' | 'status'>
  ) => {
    const newId = nextHazardId(hazards);
    const created: HazardRecord = {
      ...draft,
      id: newId,
      timestamp: new Date().toISOString(),
      status: 'Open',
    };
    setHazards((prev) => [created, ...prev]);
    setSelectedId(newId);
    showNotice(`Ingested ${newId} · ${created.location_name} (${created.hazard_type})`);
  };

  const handleSimulateDashcam = () => {
    const template =
      SIMULATED_DASHCAM_EVENTS[dashcamIndexRef.current % SIMULATED_DASHCAM_EVENTS.length];
    dashcamIndexRef.current += 1;

    const newId = nextHazardId(hazards);
    const jitterLat = Number(((Math.random() - 0.5) * 0.002).toFixed(5));
    const jitterLng = Number(((Math.random() - 0.5) * 0.002).toFixed(5));

    const created: HazardRecord = {
      id: newId,
      location_name: template.location_name,
      corridor_sector: template.corridor_sector,
      lat: Number((template.lat + jitterLat).toFixed(5)),
      lng: Number((template.lng + jitterLng).toFixed(5)),
      hazard_type: template.hazard_type,
      severity: template.severity,
      vru_exposure: template.vru_exposure,
      lighting_condition: template.lighting_condition,
      monsoon_active: template.monsoon_active,
      timestamp: new Date().toISOString(),
      status: 'Open',
      source: 'Dashcam AI',
      notes: template.notes,
    };

    setHazards((prev) => [created, ...prev]);
    setSelectedId(newId);
    showNotice(`Live dashcam event ${newId} added at ${created.location_name}.`);
  };

  const handleStatusChange = (id: string, status: HazardStatus) => {
    const target = evaluatedAll.find((h) => h.id === id);
    const ticket_id = target ? buildTicketId(target) : undefined;
    setHazards((prev) =>
      prev.map((h) => {
        if (h.id !== id) return h;
        return { ...h, status, ticket_id: status === 'Dispatched' ? buildTicketId(h) : h.ticket_id };
      })
    );
    showNotice(`Updated ${id} status to ${status}.`);

    if (status === 'Dispatched' && user && target && ticket_id) {
      void authFetch('/api/db/tickets', {
        method: 'POST',
        body: JSON.stringify({
          ticketId: ticket_id,
          hazardCode: target.id,
          locationName: target.location_name,
          assignedAgency: target.assigned_agency,
          riskScore: target.risk_score,
          status: 'Dispatched',
          summary: `${target.hazard_type} (${target.risk_band})`,
        }),
      }).catch(() => {
        // Non-blocking persistence sync
      });
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showNotice('Signed in with Google.');
    } catch (err) {
      showNotice(err instanceof Error ? `Sign-in failed: ${err.message}` : 'Sign-in cancelled.');
    }
  };

  const handleSignOut = async () => {
    try {
      await logOut();
      showNotice('Signed out.');
    } catch {
      // Ignore
    }
  };

  const corridorContext = useMemo(() => {
    const top5 = evaluatedAll
      .slice(0, 5)
      .map((h) => `${h.id} ${h.location_name} (${h.hazard_type}, Score ${h.risk_score}, ${h.assigned_agency})`)
      .join('; ');
    return `Active: ${kpis.totalActiveHazards}, Critical: ${kpis.criticalBlackspots}, Avg Risk: ${kpis.averageRiskScore}/100, Monsoon Sim: ${simulation.simulateMonsoon}, Peak Sim: ${simulation.peakEveningTraffic}. Top 5: ${top5}`;
  }, [evaluatedAll, kpis, simulation.simulateMonsoon, simulation.peakEveningTraffic]);

  const handleExportAllCsv = () => {
    const csv = buildHazardsCsv(filteredHazards.length > 0 ? filteredHazards : evaluatedAll);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bhushanoid-bengaluru-corridor-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotice(
      `Exported ${filteredHazards.length > 0 ? filteredHazards.length : evaluatedAll.length} prioritized hazards to CSV.`
    );
  };

  const simulationActive = simulation.simulateMonsoon || simulation.peakEveningTraffic;
  const isCustomDataset = hazards.length !== SAMPLE_HAZARDS.length;

  const handleResetDemoData = () => {
    setHazards(SAMPLE_HAZARDS);
    setSimulation(DEFAULT_SIMULATION);
    setSelectedId(null);
    dashcamIndexRef.current = 0;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    showNotice('Restored default 18-hazard Bengaluru ORR dataset.');
  };

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="border-b border-slate-800 bg-[#0b0f17]/95 sticky top-0 z-40">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('operations');
            }}
            className="text-sm sm:text-base font-bold tracking-[0.14em] text-slate-50 whitespace-nowrap shrink-0"
          >
            BHUSHANOID
          </a>

          {/* Zone 2: Desktop single-line nav tabs */}
          <nav aria-label="Primary workspace views" className="hidden md:flex items-center gap-7">
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-amber-500 text-slate-50'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Auth + primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer whitespace-nowrap"
                title={user.email ?? 'Signed in'}
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[110px] truncate">{user.displayName?.split(' ')[0] || 'Account'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportAllCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export CSV</span>
              <span className="sm:hidden">CSV</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Row */}
        <nav
          aria-label="Mobile workspace views"
          className="md:hidden grid grid-cols-5 border-t border-slate-800/80 bg-[#0b0f17]"
        >
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 text-[11px] font-medium border-b-2 transition-colors whitespace-nowrap truncate px-1 cursor-pointer ${
                  isActive
                    ? 'border-amber-500 text-slate-50'
                    : 'border-transparent text-slate-400'
                }`}
              >
                {tab.id === 'model' ? 'Model' : tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Workspace */}
      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-4 space-y-4">
        {/* Contextual Workspace Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-50">
              Bengaluru ORR Road Hazard &amp; Blackspot Command
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Transparent VRU-weighted risk intelligence · Hebbal to Silk Board arterial corridor
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeTab !== 'ai-suite' && (
              <button
                type="button"
                onClick={handleSimulateDashcam}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-amber-500/60 text-amber-300 hover:bg-amber-500/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                Simulate Dashcam Event
              </button>
            )}
            {isCustomDataset && (
              <button
                type="button"
                onClick={handleResetDemoData}
                className="px-3 py-1.5 text-xs text-slate-400 border border-slate-700 hover:text-slate-100 hover:border-slate-500 cursor-pointer whitespace-nowrap"
              >
                Reset Sample Data
              </button>
            )}
          </div>
        </div>

        {/* Live Action Feedback Banner */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200 flex items-center justify-between gap-4"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-emerald-300 hover:text-white text-xs cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Always-visible Live Calculated KPI Bar */}
        <KpiBar kpis={kpis} simulationActive={simulationActive} />

        {/* Active View Content */}
        {activeTab === 'operations' && (
          <div className="space-y-5">
            <ScenarioToolbar
              simulation={simulation}
              onChange={setSimulation}
              visibleCount={filteredHazards.length}
              totalCount={evaluatedAll.length}
            />

            {/* Primary 2-Column Split: Map + Risk Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch lg:h-[510px]">
              <div className="lg:col-span-8 min-w-0 h-full">
                <CorridorMap
                  hazards={filteredHazards}
                  selectedId={effectiveSelectedId}
                  onSelect={setSelectedId}
                  monsoonActive={simulation.simulateMonsoon}
                />
              </div>
              <div className="lg:col-span-4 min-w-0 h-full">
                <RiskBreakdownPanel
                  hazard={selectedHazard}
                  onStatusChange={handleStatusChange}
                  onOpenTicket={(h) => setTicketHazardId(h.id)}
                />
              </div>
            </div>

            {/* Prioritized Top Action Queue & Risk Grid Matrix */}
            <ActionQueue
              hazards={filteredHazards}
              selectedId={effectiveSelectedId}
              onSelect={setSelectedId}
              onOpenTicket={(h) => setTicketHazardId(h.id)}
              onResetFilters={() => setSimulation(DEFAULT_SIMULATION)}
            />
          </div>
        )}

        {activeTab === 'twin3d' && (
          <Corridor3DView
            hazards={filteredHazards}
            selectedId={effectiveSelectedId}
            onSelect={setSelectedId}
            onOpenTicket={(h) => setTicketHazardId(h.id)}
            monsoonActive={simulation.simulateMonsoon}
          />
        )}

        {activeTab === 'ai-suite' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
              {AI_SUB_TABS.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setAiSubTab(sub.id)}
                  className={`px-3 py-1.5 text-xs font-medium border cursor-pointer whitespace-nowrap ${
                    aiSubTab === sub.id
                      ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                      : 'border-slate-800 bg-[#0f1520] text-slate-400 hover:text-slate-100 hover:border-slate-600'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {aiSubTab === 'ingestion' && (
              <div className="space-y-5">
                <IngestionPanel
                  onSimulateDashcam={handleSimulateDashcam}
                  onAddHazard={handleAddHazard}
                  geminiConfigured={geminiConfigured}
                />
                <div className="border border-slate-800 bg-[#0f1520]">
                  <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">
                      Recent Corridor Detections
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('operations')}
                      className="text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      Open on Map
                    </button>
                  </div>
                  <div className="divide-y divide-slate-800 text-xs">
                    {evaluatedAll
                      .slice()
                      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
                      .slice(0, 6)
                      .map((h) => (
                        <div
                          key={h.id}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono text-slate-400">{h.id}</span>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="font-medium text-slate-100">{h.location_name}</span>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="text-slate-400">{h.hazard_type} · {h.source}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`font-mono font-semibold tabular-nums ${
                                h.risk_score >= 70
                                  ? 'text-red-400'
                                  : h.risk_score >= 40
                                    ? 'text-amber-400'
                                    : 'text-emerald-400'
                              }`}
                            >
                              {h.risk_score} · {h.risk_band}
                            </span>
                            <button
                              type="button"
                              onClick={() => setTicketHazardId(h.id)}
                              className="px-2.5 py-1 border border-slate-700 text-slate-200 hover:border-amber-400 hover:text-amber-300 cursor-pointer"
                            >
                              Ticket
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {aiSubTab === 'decide' && <DecidePanel initialText={triageSeedText || undefined} />}
            {aiSubTab === 'transcribe' && (
              <TranscribePanel
                onSendToTriage={(text) => {
                  setTriageSeedText(text);
                  setAiSubTab('decide');
                }}
              />
            )}
            {aiSubTab === 'svg' && <SvgLayersPanel />}
            {aiSubTab === 'video' && <VideoSimPanel />}
            {aiSubTab === 'chat' && <CommandChatPanel corridorContext={corridorContext} />}
          </div>
        )}

        {activeTab === 'records' && (
          <CloudRecordsPanel
            user={user}
            onSignIn={() => void handleSignIn()}
            kpis={kpis}
            simulationActive={simulationActive}
            monsoonSim={simulation.simulateMonsoon}
            peakSim={simulation.peakEveningTraffic}
            topHazard={evaluatedAll[0] ?? null}
          />
        )}

        {activeTab === 'model' && (
          <RiskModelView hazards={hazards} currentEvaluated={evaluatedAll} />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-800/80 py-4 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>BHUSHANOID · Indian Urban Road Safety Risk-Intelligence Terminal</span>
          <span>Formula: min(100, round(severity × VRU × condition × 4)) · Bengaluru ORR Demo Dataset</span>
        </div>
      </footer>

      {/* 1-Click Municipal Action Ticket Modal */}
      <TicketModal
        hazard={ticketHazard}
        onClose={() => setTicketHazardId(null)}
        onUpdateStatus={handleStatusChange}
      />
    </div>
  );
}
