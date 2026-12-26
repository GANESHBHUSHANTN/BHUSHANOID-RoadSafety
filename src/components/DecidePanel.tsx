import { useState } from 'react';
import { CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';

interface NoulAnswer {
  type: 'noul';
  noul: number;
  confidence: number;
}

interface ChoiceAnswer {
  type: 'choice';
  choice: string;
  probabilities: Record<string, number>;
  confidence: number;
}

interface ScoreAnswer {
  type: 'score';
  score: number;
  legend: Record<string, string>;
  probabilities: Record<string, number>;
  confidence: number;
}

interface DecideResponse {
  model: string;
  answers: {
    is_fatal_vru_risk?: NoulAnswer;
    requires_immediate_barricade?: NoulAnswer;
    assigned_agency?: ChoiceAnswer;
    urgency_level?: ScoreAnswer;
  };
}

const AGENCY_LABELS: Record<string, string> = {
  pwd: 'PWD',
  traffic_police: 'Traffic Police',
  bescom_lighting: 'BESCOM / Lighting',
  other: 'Other / Review',
};

export function DecidePanel({ initialText }: { initialText?: string }) {
  const [reportText, setReportText] = useState(
    initialText ||
      'Deep water-filled pothole spanning 1.5m across left lane under Hebbal Flyover ramp. Heavy two-wheeler traffic swerving suddenly at dusk with flickering streetlights.'
  );
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DecideResponse | null>(null);

  const handleImagePick = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleEvaluate = async () => {
    if (!reportText.trim() && !imageDataUrl) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/decide-hazard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportText: reportText.trim(), imageDataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Decisions API returned HTTP ${res.status}.`);
      } else {
        setResult(data as DecideResponse);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error calling Decisions API.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 border border-slate-800 bg-[#0f1520] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-50">
            Calibrated Hazard Triage (Decisions API)
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Evaluates yes/no fatality risk, barricading need, owning agency, and dispatch urgency using <span className="font-mono text-slate-200">gemini-decision-2</span> with calibrated probabilities.
          </p>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Hazard report text</span>
          <textarea
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
            rows={5}
            maxLength={4000}
            className="w-full bg-[#0b0f17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            placeholder="Describe junction, hazard, lighting, rain, and two-wheeler/pedestrian exposure..."
          />
        </label>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Optional frame attachment</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleImagePick(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:border file:border-slate-700 file:bg-[#0b0f17] file:text-slate-200 hover:file:border-amber-400 cursor-pointer"
          />
          {imageDataUrl && (
            <button
              type="button"
              onClick={() => setImageDataUrl('')}
              className="text-[11px] text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              Remove attached image
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleEvaluate}
          disabled={loading || (!reportText.trim() && !imageDataUrl)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
          {loading ? 'Evaluating Probabilities...' : 'Run Decisions API Triage'}
        </button>

        {error && (
          <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="lg:col-span-7 border border-slate-800 bg-[#0f1520] p-5 space-y-4">
        <h4 className="text-sm font-semibold text-slate-100">Calibrated Decision Output</h4>
        {!result ? (
          <div className="h-64 flex items-center justify-center border border-dashed border-slate-800 text-xs text-slate-500">
            Submit a report to inspect calibrated yes/no, choice, and rubric scores.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Yes/No Gates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.answers.is_fatal_vru_risk && (
                <div className="border border-slate-800 bg-[#0b0f17] p-3 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Fatal VRU Risk Gate</div>
                  <div className="text-lg font-mono font-semibold tabular-nums text-slate-50">
                    {Math.round(result.answers.is_fatal_vru_risk.noul * 100)}% YES
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 overflow-hidden">
                    <div
                      className={result.answers.is_fatal_vru_risk.noul >= 0.65 ? 'h-full bg-red-500' : 'h-full bg-amber-500'}
                      style={{ width: `${Math.round(result.answers.is_fatal_vru_risk.noul * 100)}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Confidence: {(result.answers.is_fatal_vru_risk.confidence * 100).toFixed(1)}%
                  </div>
                </div>
              )}

              {result.answers.requires_immediate_barricade && (
                <div className="border border-slate-800 bg-[#0b0f17] p-3 space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Immediate Barricade</div>
                  <div className="text-lg font-mono font-semibold tabular-nums text-slate-50">
                    {Math.round(result.answers.requires_immediate_barricade.noul * 100)}% YES
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 overflow-hidden">
                    <div
                      className={result.answers.requires_immediate_barricade.noul >= 0.6 ? 'h-full bg-amber-400' : 'h-full bg-emerald-500'}
                      style={{ width: `${Math.round(result.answers.requires_immediate_barricade.noul * 100)}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Confidence: {(result.answers.requires_immediate_barricade.confidence * 100).toFixed(1)}%
                  </div>
                </div>
              )}
            </div>

            {/* Agency Routing Choice */}
            {result.answers.assigned_agency && (
              <div className="border border-slate-800 bg-[#0b0f17] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Primary Agency Routing</span>
                  <span className="text-xs font-mono font-semibold text-amber-300">
                    {AGENCY_LABELS[result.answers.assigned_agency.choice] ?? result.answers.assigned_agency.choice}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {Object.entries(result.answers.assigned_agency.probabilities)
                    .sort(([, a], [, b]) => b - a)
                    .map(([key, prob]) => (
                      <div key={key} className="space-y-0.5">
                        <div className="flex justify-between text-[11px] font-mono">
                          <span className="text-slate-300">{AGENCY_LABELS[key] ?? key}</span>
                          <span className="text-slate-400 tabular-nums">{(prob * 100).toFixed(1)}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-800">
                          <div className="h-full bg-sky-500" style={{ width: `${Math.max(1, Math.round(prob * 100))}%` }} />
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Urgency Rubric Score */}
            {result.answers.urgency_level && (
              <div className="border border-slate-800 bg-[#0b0f17] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">Dispatch Urgency Rubric</span>
                  <span className="text-sm font-mono font-semibold text-slate-100 tabular-nums">
                    {result.answers.urgency_level.score.toFixed(2)} / {Object.keys(result.answers.urgency_level.legend).length - 1}
                  </span>
                </div>
                <div className="space-y-1 text-[11px]">
                  {Object.entries(result.answers.urgency_level.legend).map(([idx, label]) => {
                    const prob = result.answers.urgency_level?.probabilities[idx] ?? 0;
                    return (
                      <div key={idx} className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/60 last:border-0">
                        <span className="text-slate-300">{idx}: {label}</span>
                        <span className="font-mono text-slate-400 tabular-nums shrink-0">{(prob * 100).toFixed(1)}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
