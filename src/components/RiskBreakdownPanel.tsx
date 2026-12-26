import { FileText, MapPin } from 'lucide-react';
import type { EvaluatedHazard, HazardStatus } from '../types/hazard';

interface RiskBreakdownPanelProps {
  hazard: EvaluatedHazard | null;
  onStatusChange: (id: string, status: HazardStatus) => void;
  onOpenTicket: (hazard: EvaluatedHazard) => void;
}

const STATUS_OPTIONS: HazardStatus[] = ['Open', 'Dispatched', 'Resolved'];

export function RiskBreakdownPanel({
  hazard,
  onStatusChange,
  onOpenTicket,
}: RiskBreakdownPanelProps) {
  if (!hazard) {
    return (
      <aside
        aria-label="Selected Hazard Risk Breakdown"
        className="border border-slate-800 bg-[#0f1520] p-6 flex flex-col items-center justify-center text-center min-h-[460px]"
      >
        <MapPin className="w-6 h-6 text-slate-600 mb-3" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-slate-200">
          Select a corridor hazard pin
        </h3>
        <p className="text-xs text-slate-400 mt-1.5 max-w-[260px]">
          Click any pin on the Bengaluru map or row in the queue to inspect its transparent risk calculation.
        </p>
      </aside>
    );
  }

  const bandColor =
    hazard.risk_score >= 70
      ? 'text-red-400'
      : hazard.risk_score >= 40
        ? 'text-amber-400'
        : 'text-emerald-400';

  const barColor =
    hazard.risk_score >= 70
      ? 'bg-red-500'
      : hazard.risk_score >= 40
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  return (
    <aside
      aria-label="Selected Hazard Risk Breakdown"
      data-testid="risk-breakdown-panel"
      className="border border-slate-800 bg-[#0f1520] flex flex-col justify-between h-full min-h-[420px]"
    >
      <div>
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
            <span>{hazard.id} · {hazard.source}</span>
            <span>{hazard.status}</span>
          </div>
          <h3 className="text-sm font-semibold text-slate-50 mt-1 leading-snug">
            {hazard.location_name}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {hazard.corridor_sector} · {hazard.hazard_type}
          </p>
        </div>

        {/* Score Summary */}
        <div className="px-4 py-3 border-b border-slate-800 bg-[#0b1019]">
          <div className="flex items-end justify-between gap-2">
            <div>
              <span className="text-[11px] text-slate-400 block">Computed Risk Score</span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className={`text-3xl leading-none font-semibold font-mono tabular-nums ${bandColor}`}>
                  {hazard.risk_score}
                </span>
                <span className="text-xs font-medium text-slate-400 font-mono">/ 100</span>
              </div>
            </div>
            <div className="text-right">
              <span className={`text-xs font-semibold ${bandColor}`}>
                {hazard.risk_band} Risk
              </span>
              {hazard.score_delta !== 0 && (
                <p className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                  Base {hazard.baseline_score} ({hazard.score_delta > 0 ? `+${hazard.score_delta}` : hazard.score_delta})
                </p>
              )}
            </div>
          </div>
          <div className="w-full h-1.5 bg-slate-800 mt-2.5 overflow-hidden" aria-hidden="true">
            <div
              className={`h-full transition-all duration-200 ${barColor}`}
              style={{ width: `${hazard.risk_score}%` }}
            />
          </div>
        </div>

        {/* Formula Breakdown */}
        <div className="px-4 py-3 space-y-2.5 border-b border-slate-800">
          <div className="bg-[#0b0f17] border border-slate-800 px-3 py-1.5 text-[11px] font-mono text-slate-300 leading-snug tabular-nums">
            <div className="text-slate-400">
              min(100, round(sev × VRU × cond × 4))
            </div>
            <div className="mt-0.5 text-slate-100">
              = round({hazard.severity} × {hazard.effective_vru_exposure.toFixed(2)} ×{' '}
              {hazard.condition_multiplier.toFixed(4)} × 4) ={' '}
              <span className={`font-semibold ${bandColor}`}>{hazard.risk_score}</span>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div>
              <dt className="text-[11px] text-slate-500">Severity</dt>
              <dd className="text-slate-100 font-mono tabular-nums">{hazard.severity} / 10</dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">VRU Exposure</dt>
              <dd className="text-slate-100 font-mono tabular-nums">
                {hazard.effective_vru_exposure.toFixed(2)}×
                {hazard.effective_vru_exposure !== hazard.vru_exposure && (
                  <span className="text-amber-400 ml-1 text-[10px]">({hazard.vru_exposure.toFixed(1)})</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Lighting</dt>
              <dd className="text-slate-100 font-mono tabular-nums">
                {hazard.effective_lighting} ({hazard.lighting_multiplier.toFixed(2)}×)
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Monsoon Surface</dt>
              <dd className="text-slate-100 font-mono tabular-nums">
                {hazard.effective_monsoon ? 'Active (1.25×)' : 'Dry (1.00×)'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Assigned Agency</dt>
              <dd className="text-slate-100">{hazard.assigned_agency}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Target SLA</dt>
              <dd className="text-slate-100 font-mono tabular-nums">
                {hazard.recommended_sla_hours} hrs
              </dd>
            </div>
          </dl>
        </div>

        {/* Field Note & Coordinates */}
        <div className="px-4 py-2.5 space-y-1">
          <p className="text-xs text-slate-300 leading-snug line-clamp-2">{hazard.notes}</p>
          <p className="text-[11px] font-mono text-slate-500 tabular-nums">
            {hazard.lat.toFixed(5)}°N, {hazard.lng.toFixed(5)}°E ·{' '}
            {new Date(hazard.timestamp).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            IST
          </p>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-3 border-t border-slate-800 space-y-2 bg-[#0b1019]">
        <div className="grid grid-cols-3 border border-slate-700 bg-[#0b0f17]" role="group" aria-label="Workflow Status">
          {STATUS_OPTIONS.map((status) => {
            const active = hazard.status === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => onStatusChange(hazard.id, status)}
                className={`py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-200 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onOpenTicket(hazard)}
          className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          Generate Action Ticket
        </button>
      </div>
    </aside>
  );
}
