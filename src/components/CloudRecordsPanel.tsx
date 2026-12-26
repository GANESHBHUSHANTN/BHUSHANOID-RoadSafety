import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { BookmarkPlus, LogIn, RefreshCw, Trash2 } from 'lucide-react';
import {
  authFetch,
  deleteCorridorSnapshot,
  listCorridorSnapshots,
  saveCorridorSnapshot,
  type CorridorSnapshotDoc,
} from '../lib/firebase';
import type { CorridorKpis, EvaluatedHazard } from '../types/hazard';

interface SqlHazardRow {
  id: number;
  hazardCode: string;
  locationName: string;
  hazardType: string;
  riskScore: number;
  status: string;
  createdAt: string;
}

interface SqlTicketRow {
  id: number;
  ticketId: string;
  hazardCode: string;
  locationName: string;
  assignedAgency: string;
  riskScore: number;
  status: string;
}

interface CloudRecordsPanelProps {
  user: User | null;
  onSignIn: () => void;
  kpis: CorridorKpis;
  simulationActive: boolean;
  monsoonSim: boolean;
  peakSim: boolean;
  topHazard: EvaluatedHazard | null;
}

export function CloudRecordsPanel({
  user,
  onSignIn,
  kpis,
  monsoonSim,
  peakSim,
  topHazard,
}: CloudRecordsPanelProps) {
  const [sqlHazards, setSqlHazards] = useState<SqlHazardRow[]>([]);
  const [sqlTickets, setSqlTickets] = useState<SqlTicketRow[]>([]);
  const [snapshots, setSnapshots] = useState<CorridorSnapshotDoc[]>([]);
  const [snapshotTitle, setSnapshotTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = async () => {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const [dbRes, fsSnaps] = await Promise.all([
        authFetch('/api/db/records'),
        listCorridorSnapshots(),
      ]);
      const dbData = await dbRes.json();
      if (!dbRes.ok) {
        setError(dbData?.error || 'Could not load saved records.');
      } else {
        setSqlHazards(Array.isArray(dbData.hazards) ? dbData.hazards : []);
        setSqlTickets(Array.isArray(dbData.tickets) ? dbData.tickets : []);
      }
      setSnapshots(fsSnaps);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch saved records.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (user) {
      void loadAll();
    } else {
      setSqlHazards([]);
      setSqlTickets([]);
      setSnapshots([]);
    }
  }, [user?.uid]);

  const handleSaveSnapshot = async () => {
    if (!user) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await saveCorridorSnapshot({
        title: snapshotTitle.trim() || `ORR Snapshot (${new Date().toLocaleDateString()})`,
        avgRiskScore: kpis.averageRiskScore,
        criticalCount: kpis.criticalBlackspots,
        activeHazardCount: kpis.totalActiveHazards,
        monsoonSim,
        peakSim,
        notes: topHazard ? `Top blackspot: ${topHazard.id} ${topHazard.location_name}` : '',
      });
      setSnapshotTitle('');
      setMessage('Corridor snapshot saved to Firestore.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save snapshot.');
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveTopHazard = async () => {
    if (!user || !topHazard) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await authFetch('/api/db/hazards', {
        method: 'POST',
        body: JSON.stringify({
          hazardCode: topHazard.id,
          locationName: topHazard.location_name,
          corridorSector: topHazard.corridor_sector,
          lat: topHazard.lat,
          lng: topHazard.lng,
          hazardType: topHazard.hazard_type,
          severity: topHazard.severity,
          vruExposure: topHazard.vru_exposure,
          lightingCondition: topHazard.lighting_condition,
          monsoonActive: topHazard.monsoon_active,
          status: topHazard.status,
          source: topHazard.source,
          notes: topHazard.notes,
          riskScore: topHazard.risk_score,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to save hazard report.');
      setMessage(`Archived ${topHazard.id} to PostgreSQL.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to archive hazard.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSqlHazard = async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch(`/api/db/hazards/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error || 'Failed to delete record.');
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await deleteCorridorSnapshot(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Snapshot delete failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="border border-slate-800 bg-[#0f1520] p-10 flex flex-col items-center justify-center text-center gap-4">
        <h3 className="text-base font-semibold text-slate-50">Sign in to access saved corridor records</h3>
        <p className="text-xs text-slate-400 max-w-md">
          Authenticate with Google to archive hazard reports, track dispatched tickets, and save simulation snapshots across sessions.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
        >
          <LogIn className="w-3.5 h-3.5" />
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#0f1520] p-4">
        <div className="text-xs text-slate-300">
          Signed in as <span className="font-semibold text-slate-50">{user.displayName || user.email}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={snapshotTitle}
            onChange={(e) => setSnapshotTitle(e.target.value)}
            placeholder="Snapshot label..."
            className="bg-[#0b0f17] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveSnapshot()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Save Snapshot
          </button>
          <button
            type="button"
            disabled={busy || !topHazard}
            onClick={() => void handleArchiveTopHazard()}
            className="px-3 py-1.5 text-xs border border-slate-700 text-slate-200 hover:border-amber-400 disabled:opacity-50 cursor-pointer"
          >
            Archive Top Blackspot
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadAll()}
            className="p-1.5 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Refresh saved records"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">{error}</div>}
      {message && <div className="border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">{message}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-slate-800 bg-[#0f1520]">
          <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-100">
            Saved Simulation Snapshots ({snapshots.length})
          </div>
          <div className="divide-y divide-slate-800 text-xs">
            {snapshots.length === 0 ? (
              <p className="p-4 text-slate-500">No snapshots saved yet.</p>
            ) : (
              snapshots.map((s) => (
                <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-100">{s.title}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Avg {s.avgRiskScore} · {s.criticalCount} Critical · {s.activeHazardCount} Active
                      {s.monsoonSim ? ' · Monsoon' : ''}
                      {s.peakSim ? ' · Peak' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSnapshot(s.id)}
                    className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                    aria-label="Delete snapshot"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="border border-slate-800 bg-[#0f1520]">
          <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-100">
            Archived Hazard Reports ({sqlHazards.length})
          </div>
          <div className="divide-y divide-slate-800 text-xs">
            {sqlHazards.length === 0 ? (
              <p className="p-4 text-slate-500">Archive a blackspot above to store it persistently.</p>
            ) : (
              sqlHazards.map((h) => (
                <div key={h.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-100">{h.hazardCode} · {h.locationName}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {h.hazardType} · Score {h.riskScore} · {h.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSqlHazard(h.id)}
                    className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                    aria-label="Delete archived hazard"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="border border-slate-800 bg-[#0f1520]">
        <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-100">
          Persisted Action Tickets ({sqlTickets.length})
        </div>
        <div className="divide-y divide-slate-800 text-xs">
          {sqlTickets.length === 0 ? (
            <p className="p-4 text-slate-500">Dispatch an action ticket while signed in to log it permanently.</p>
          ) : (
            sqlTickets.map((t) => (
              <div key={t.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-slate-200">{t.ticketId} · {t.hazardCode}</div>
                <div className="text-slate-300">{t.locationName}</div>
                <div className="font-mono text-amber-300">{t.assignedAgency} · {t.status}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
