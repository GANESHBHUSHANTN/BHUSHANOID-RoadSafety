import { useState } from 'react';
import { FileText, LayoutGrid, List, RotateCcw } from 'lucide-react';
import type { EvaluatedHazard } from '../types/hazard';

interface ActionQueueProps {
  hazards: EvaluatedHazard[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenTicket: (hazard: EvaluatedHazard) => void;
  onResetFilters: () => void;
}

export function ActionQueue({
  hazards,
  selectedId,
  onSelect,
  onOpenTicket,
  onResetFilters,
}: ActionQueueProps) {
  const [viewMode, setViewMode] = useState<'queue' | 'grid'>('queue');

  const getScoreColor = (score: number, resolved: boolean) => {
    if (resolved) return 'text-slate-400';
    if (score >= 70) return 'text-red-400';
    if (score >= 40) return 'text-amber-400';
    return 'text-emerald-400';
  };

  const getScoreBox = (score: number, resolved: boolean) => {
    if (resolved) return 'bg-slate-800/80 border-slate-700 text-slate-300';
    if (score >= 70) return 'bg-red-500/15 border-red-500/40 text-red-300';
    if (score >= 40) return 'bg-amber-500/15 border-amber-500/40 text-amber-300';
    return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';
  };

  return (
    <section
      aria-label="Prioritized Top Action Queue"
      className="border border-slate-800 bg-[#0f1520]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Top Action Queue
          </h2>
          <p className="text-xs text-slate-400">
            Strictly ranked by computed Risk Score (highest fatality risk first) · {hazards.length} shown
          </p>
        </div>

        <div className="flex items-center border border-slate-700 bg-[#0b0f17]" role="tablist" aria-label="Action queue layout">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'queue'}
            onClick={() => setViewMode('queue')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              viewMode === 'queue'
                ? 'bg-slate-200 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <List className="w-3.5 h-3.5" aria-hidden="true" />
            Priority Cards
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'grid'}
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              viewMode === 'grid'
                ? 'bg-slate-200 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            Risk Grid
          </button>
        </div>
      </div>

      {/* Empty State */}
      {hazards.length === 0 ? (
        <div className="py-12 px-6 text-center">
          <p className="text-sm font-medium text-slate-200">
            No hazards match your current filters
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Try clearing the search query or switching the hazard type selector back to all types.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'queue' ? (
        <div
          data-testid="action-queue-list"
          className="divide-y divide-slate-800"
        >
          {hazards.map((hazard, index) => {
            const isSelected = hazard.id === selectedId;
            const isResolved = hazard.status === 'Resolved';
            return (
              <article
                key={hazard.id}
                className={`p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 transition-colors ${
                  isSelected ? 'bg-slate-800/45' : 'hover:bg-slate-800/25'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {/* Rank & Score */}
                  <div className="flex flex-col items-center shrink-0 w-14">
                    <div
                      className={`w-full py-1.5 text-center font-mono text-lg font-semibold tabular-nums border ${getScoreBox(
                        hazard.risk_score,
                        isResolved
                      )}`}
                    >
                      {hazard.risk_score}
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 mt-1 tabular-nums">
                      Rank #{index + 1}
                    </span>
                  </div>

                  {/* Metadata */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <span className="font-mono text-slate-300">{hazard.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className={getScoreColor(hazard.risk_score, isResolved)}>
                        {hazard.risk_band} Risk
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{hazard.hazard_type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{hazard.status}</span>
                      {hazard.score_delta !== 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-amber-300 tabular-nums">
                            {hazard.score_delta > 0
                              ? `+${hazard.score_delta}`
                              : hazard.score_delta}{' '}
                            in scenario
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelect(hazard.id)}
                      className="text-left text-sm font-semibold text-slate-100 hover:text-amber-300 transition-colors mt-1 cursor-pointer focus-visible:outline-none focus-visible:underline"
                    >
                      {hazard.location_name}
                    </button>

                    <p className="text-xs text-slate-400 mt-1 tabular-nums">
                      {hazard.corridor_sector} · Agency: {hazard.assigned_agency} · SLA:{' '}
                      {hazard.recommended_sla_hours}h · Severity {hazard.severity}/10 · VRU{' '}
                      {hazard.effective_vru_exposure.toFixed(2)}× · {hazard.effective_lighting}
                      {hazard.effective_monsoon ? ' · Monsoon' : ''}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0 pl-[70px] lg:pl-0">
                  <button
                    type="button"
                    onClick={() => onSelect(hazard.id)}
                    className="px-3 py-2 text-xs font-medium border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Inspect Pin
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTicket(hazard)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    Generate Action Ticket
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto" data-testid="risk-grid-table">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0b1019] text-[11px] font-medium text-slate-400">
                <th className="py-2.5 px-4">ID</th>
                <th className="py-2.5 px-3">Location</th>
                <th className="py-2.5 px-3">Hazard Type</th>
                <th className="py-2.5 px-3 text-right">Sev</th>
                <th className="py-2.5 px-3 text-right">VRU</th>
                <th className="py-2.5 px-3">Condition</th>
                <th className="py-2.5 px-3 text-right">Score</th>
                <th className="py-2.5 px-3">Agency</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Ticket</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-xs">
              {hazards.map((hazard) => {
                const isSelected = hazard.id === selectedId;
                const isResolved = hazard.status === 'Resolved';
                return (
                  <tr
                    key={hazard.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-slate-800/45' : 'hover:bg-slate-800/25'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono text-slate-300 whitespace-nowrap">
                      {hazard.id}
                    </td>
                    <td className="py-2.5 px-3 max-w-[260px]">
                      <button
                        type="button"
                        onClick={() => onSelect(hazard.id)}
                        className="text-left font-medium text-slate-100 hover:text-amber-300 cursor-pointer truncate block max-w-full"
                      >
                        {hazard.location_name}
                      </button>
                      <span className="text-[11px] text-slate-500">{hazard.corridor_sector}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                      {hazard.hazard_type}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                      {hazard.severity}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                      {hazard.effective_vru_exposure.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap tabular-nums">
                      {hazard.effective_lighting}
                      {hazard.effective_monsoon ? ' + Monsoon' : ''} ({hazard.condition_multiplier.toFixed(2)}×)
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${getScoreColor(
                        hazard.risk_score,
                        isResolved
                      )}`}
                    >
                      {hazard.risk_score} · {hazard.risk_band}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                      {hazard.assigned_agency}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                      {hazard.status}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenTicket(hazard)}
                        className="px-2.5 py-1 text-[11px] font-medium border border-slate-700 text-slate-200 hover:bg-amber-500 hover:border-amber-500 hover:text-slate-950 transition-colors cursor-pointer"
                      >
                        Ticket
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
