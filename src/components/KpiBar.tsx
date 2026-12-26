import type { CorridorKpis } from '../types/hazard';

interface KpiBarProps {
  kpis: CorridorKpis;
  simulationActive: boolean;
}

export function KpiBar({ kpis, simulationActive }: KpiBarProps) {
  const scoreDelta = kpis.averageRiskScore - kpis.baselineAverageRiskScore;

  return (
    <section
      aria-label="Corridor Key Performance Indicators"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-slate-800 bg-[#0f1520] divide-y sm:divide-y-0 sm:divide-x divide-slate-800"
    >
      {/* KPI 1: Total Active Hazards */}
      <div className="px-4 py-3.5 flex flex-col justify-between gap-1.5 min-w-0">
        <span className="text-xs font-medium text-slate-400">
          Active Hazards Detected
        </span>
        <div className="flex items-baseline gap-2">
          <span
            data-testid="kpi-active-hazards"
            className="text-2xl sm:text-[26px] leading-none font-semibold tracking-tight text-slate-50 font-mono tabular-nums"
          >
            {kpis.totalActiveHazards}
          </span>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            / {kpis.totalDetectedHazards} total
          </span>
        </div>
        <p className="text-xs text-slate-500 tabular-nums">
          {kpis.dispatchedCount} dispatched · {kpis.resolvedCount} resolved
        </p>
      </div>

      {/* KPI 2: Critical Blackspots */}
      <div className="px-4 py-3.5 flex flex-col justify-between gap-1.5 min-w-0 border-t sm:border-t-0 border-slate-800">
        <span className="text-xs font-medium text-slate-400">
          Critical Blackspots (Score ≥ 70)
        </span>
        <div className="flex items-baseline gap-2">
          <span
            data-testid="kpi-critical-count"
            className={`text-2xl sm:text-[26px] leading-none font-semibold tracking-tight font-mono tabular-nums ${
              kpis.criticalBlackspots > 0 ? 'text-red-400' : 'text-slate-100'
            }`}
          >
            {kpis.criticalBlackspots}
          </span>
          <span className="text-xs font-medium text-red-400/90">
            {kpis.criticalBlackspots === 0 ? 'Clear' : 'High fatality risk'}
          </span>
        </div>
        <p className="text-xs text-slate-500 tabular-nums">
          {kpis.moderateCount} moderate (40–69) · {kpis.lowCount} low (0–39)
        </p>
      </div>

      {/* KPI 3: Average Corridor Risk Score */}
      <div className="px-4 py-3.5 flex flex-col justify-between gap-1.5 min-w-0 border-t xl:border-t-0 border-slate-800">
        <span className="text-xs font-medium text-slate-400">
          Average Corridor Risk Score
        </span>
        <div className="flex items-baseline gap-2">
          <span
            data-testid="kpi-avg-risk"
            className={`text-2xl sm:text-[26px] leading-none font-semibold tracking-tight font-mono tabular-nums ${
              kpis.averageRiskScore >= 70
                ? 'text-red-400'
                : kpis.averageRiskScore >= 40
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            }`}
          >
            {kpis.averageRiskScore}
          </span>
          <span className="text-xs text-slate-400 font-mono tabular-nums">/ 100</span>
          {simulationActive && scoreDelta !== 0 && (
            <span
              className={`text-xs font-mono tabular-nums ${
                scoreDelta > 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta} vs base
            </span>
          )}
        </div>
        <div className="w-full h-1.5 bg-slate-800 overflow-hidden" aria-hidden="true">
          <div
            className={`h-full transition-all duration-200 ${
              kpis.averageRiskScore >= 70
                ? 'bg-red-500'
                : kpis.averageRiskScore >= 40
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
            }`}
            style={{ width: `${Math.min(100, Math.max(0, kpis.averageRiskScore))}%` }}
          />
        </div>
      </div>

      {/* KPI 4: Estimated Crashes / Fatalities Prevented */}
      <div className="px-4 py-3.5 flex flex-col justify-between gap-1.5 min-w-0 border-t xl:border-t-0 border-slate-800">
        <span className="text-xs font-medium text-slate-400">
          Est. Crashes Prevented / yr
        </span>
        <div className="flex items-baseline gap-2">
          <span
            data-testid="kpi-prevented"
            className="text-2xl sm:text-[26px] leading-none font-semibold tracking-tight text-emerald-400 font-mono tabular-nums"
          >
            {kpis.estimatedCrashesPrevented.toFixed(1)}
          </span>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            ~{kpis.estimatedLivesSaved.toFixed(1)} lives
          </span>
        </div>
        <p className="text-xs text-slate-500">
          25% targeted reduction model
        </p>
      </div>
    </section>
  );
}
