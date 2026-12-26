import { HAZARD_TYPES, type EvaluatedHazard, type HazardRecord } from '../types/hazard';
import { evaluateAndRankHazards } from '../utils/riskEngine';

interface RiskModelViewProps {
  hazards: HazardRecord[];
  currentEvaluated: EvaluatedHazard[];
}

export function RiskModelView({ hazards, currentEvaluated }: RiskModelViewProps) {
  const baseline = evaluateAndRankHazards(hazards, {
    simulateMonsoon: false,
    peakEveningTraffic: false,
  }).filter((h) => h.status !== 'Resolved');

  const current = currentEvaluated.filter((h) => h.status !== 'Resolved');

  const worstCase = evaluateAndRankHazards(hazards, {
    simulateMonsoon: true,
    peakEveningTraffic: true,
  }).filter((h) => h.status !== 'Resolved');

  const avgForType = (list: EvaluatedHazard[], type: string) => {
    const subset = list.filter((h) => h.hazard_type === type);
    if (subset.length === 0) return 0;
    return Math.round(subset.reduce((sum, h) => sum + h.risk_score, 0) / subset.length);
  };

  return (
    <section aria-label="Transparent BHUSHANOID Risk Engine" className="space-y-6">
      {/* Formula Specification */}
      <div className="border border-slate-800 bg-[#0f1520] p-6">
        <h2 className="text-base font-semibold text-slate-100">
          Transparent BHUSHANOID Risk Engine
        </h2>
        <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
          Every score across the Bengaluru arterial corridor is computed deterministically in real time so traffic engineers and municipal commissioners can audit exactly why a junction ranks as a Critical Blackspot.
        </p>

        <div className="mt-4 bg-[#0b0f17] border border-slate-800 p-4 font-mono text-sm sm:text-base text-slate-100 overflow-x-auto">
          Risk Score = min(100, round(severity × vru_exposure × condition_multiplier × 4))
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
          <div className="border border-slate-800 bg-[#0b1019] p-4">
            <h3 className="text-xs font-semibold text-slate-200">Severity &amp; VRU Exposure</h3>
            <dl className="mt-2.5 space-y-1.5 text-xs text-slate-400 tabular-nums">
              <div className="flex justify-between">
                <dt>Base Severity</dt>
                <dd className="font-mono text-slate-200">1 – 10</dd>
              </div>
              <div className="flex justify-between">
                <dt>VRU Density Multiplier</dt>
                <dd className="font-mono text-slate-200">1.00× – 2.50×</dd>
              </div>
              <div className="flex justify-between">
                <dt>Peak Evening Surge</dt>
                <dd className="font-mono text-amber-300">+0.25 (cap 2.50×)</dd>
              </div>
            </dl>
          </div>

          <div className="border border-slate-800 bg-[#0b1019] p-4">
            <h3 className="text-xs font-semibold text-slate-200">Condition Multipliers</h3>
            <dl className="mt-2.5 space-y-1.5 text-xs text-slate-400 tabular-nums">
              <div className="flex justify-between">
                <dt>Daylight</dt>
                <dd className="font-mono text-slate-200">1.00×</dd>
              </div>
              <div className="flex justify-between">
                <dt>Dusk</dt>
                <dd className="font-mono text-amber-300">1.15×</dd>
              </div>
              <div className="flex justify-between">
                <dt>Night / Unlit</dt>
                <dd className="font-mono text-red-400">1.35×</dd>
              </div>
              <div className="flex justify-between">
                <dt>Monsoon Active</dt>
                <dd className="font-mono text-sky-300">× 1.25 (compounded)</dd>
              </div>
            </dl>
          </div>

          <div className="border border-slate-800 bg-[#0b1019] p-4">
            <h3 className="text-xs font-semibold text-slate-200">Risk Bands &amp; Agency SLA</h3>
            <dl className="mt-2.5 space-y-1.5 text-xs text-slate-400 tabular-nums">
              <div className="flex justify-between">
                <dt className="text-emerald-400">Low Risk</dt>
                <dd className="font-mono text-slate-200">0 – 39 (Standard SLA)</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-amber-400">Moderate Risk</dt>
                <dd className="font-mono text-slate-200">40 – 69 (Scheduled)</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-red-400">Critical Blackspot</dt>
                <dd className="font-mono text-slate-200">70 – 100 (50% SLA)</dd>
              </div>
              <div className="flex justify-between">
                <dt>Reduction Target</dt>
                <dd className="font-mono text-emerald-300">25% crashes / yr</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Comparative Bar Matrix by Hazard Type */}
      <div className="border border-slate-800 bg-[#0f1520] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Scenario Stress Test by Hazard Category
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Average active risk score comparing Baseline, Current Scenario, and Peak Monsoon Worst-Case
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-500" aria-hidden="true" />
              Baseline
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-amber-500" aria-hidden="true" />
              Current
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-red-500" aria-hidden="true" />
              Monsoon + Peak
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {HAZARD_TYPES.map((type) => {
            const count = current.filter((h) => h.hazard_type === type).length;
            const b = avgForType(baseline, type);
            const c = avgForType(current, type);
            const w = avgForType(worstCase, type);

            return (
              <div key={type} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    {type}{' '}
                    <span className="text-slate-500 font-mono tabular-nums">({count} active)</span>
                  </span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    Base {b} · Current {c} · Worst {w}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-800">
                    <div className="h-full bg-slate-500" style={{ width: `${b}%` }} />
                  </div>
                  <div className="w-full h-1.5 bg-slate-800">
                    <div className="h-full bg-amber-500 transition-all duration-200" style={{ width: `${c}%` }} />
                  </div>
                  <div className="w-full h-1.5 bg-slate-800">
                    <div className="h-full bg-red-500" style={{ width: `${w}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
