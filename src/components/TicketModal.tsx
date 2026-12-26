import { useEffect, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import type { AlertLanguage, EvaluatedHazard, HazardStatus } from '../types/hazard';
import {
  buildHazardsCsv,
  buildTicketId,
  generateCitizenAlert,
} from '../utils/riskEngine';

interface TicketModalProps {
  hazard: EvaluatedHazard | null;
  onClose: () => void;
  onUpdateStatus: (id: string, status: HazardStatus) => void;
}

const LANGUAGE_LABELS: Array<{ code: AlertLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
];

export function TicketModal({ hazard, onClose, onUpdateStatus }: TicketModalProps) {
  const [language, setLanguage] = useState<AlertLanguage>('en');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [hazard?.id, language]);

  useEffect(() => {
    if (!hazard) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [hazard, onClose]);

  if (!hazard) return null;

  const ticketId = buildTicketId(hazard);
  const alertText = generateCitizenAlert(hazard, language);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(alertText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy via textarea for restricted iframe contexts
      const el = document.createElement('textarea');
      el.value = alertText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildHazardsCsv([hazard]);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${ticketId.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-modal-title"
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-slate-700 bg-[#0f1520] text-slate-100 shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-800 bg-[#0b1019]">
          <div>
            <p className="text-xs font-mono text-amber-400 tabular-nums">{ticketId}</p>
            <h2 id="ticket-modal-title" className="text-lg font-semibold text-slate-50 mt-0.5">
              Municipal Action Ticket
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {hazard.location_name} · {hazard.corridor_sector}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close action ticket modal"
            className="p-2 text-slate-400 hover:text-white border border-slate-800 hover:border-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {/* Dispatch Metadata */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 border border-slate-800 bg-[#0b0f17] p-4 text-xs">
            <div>
              <dt className="text-slate-500">Assigned Agency</dt>
              <dd className="text-slate-100 font-semibold mt-1">{hazard.assigned_agency}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Priority Risk</dt>
              <dd
                className={`font-mono font-semibold tabular-nums mt-1 ${
                  hazard.risk_score >= 70
                    ? 'text-red-400'
                    : hazard.risk_score >= 40
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {hazard.risk_score}/100 ({hazard.risk_band})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Recommended SLA</dt>
              <dd className="text-slate-100 font-mono tabular-nums mt-1">
                {hazard.recommended_sla_hours} hours
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd className="text-slate-100 mt-1">{hazard.status}</dd>
            </div>
          </dl>

          {/* GPS & Formula Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="border border-slate-800 p-3.5 space-y-1.5">
              <p className="font-medium text-slate-300">Location &amp; Unit</p>
              <p className="text-slate-400">{hazard.agency_unit}</p>
              <p className="font-mono text-slate-200 tabular-nums">
                {hazard.lat.toFixed(5)}°N, {hazard.lng.toFixed(5)}°E
              </p>
              <p className="text-slate-400">Hazard Type: {hazard.hazard_type}</p>
            </div>
            <div className="border border-slate-800 p-3.5 space-y-1.5">
              <p className="font-medium text-slate-300">Risk Breakdown</p>
              <p className="font-mono text-slate-200 tabular-nums">
                {hazard.severity} × {hazard.effective_vru_exposure.toFixed(2)} ×{' '}
                {hazard.condition_multiplier.toFixed(4)} × 4 = {hazard.risk_score}
              </p>
              <p className="text-slate-400">
                Lighting: {hazard.effective_lighting} ({hazard.lighting_multiplier.toFixed(2)}×)
              </p>
              <p className="text-slate-400">
                Monsoon Surface: {hazard.effective_monsoon ? 'Active (1.25×)' : 'Dry (1.00×)'}
              </p>
            </div>
          </div>

          {/* Multilingual Citizen Alert Preview */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Citizen Alert Preview
              </h3>
              <div
                className="flex items-center border border-slate-700 bg-[#0b0f17]"
                role="tablist"
                aria-label="Citizen alert language"
              >
                {LANGUAGE_LABELS.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    role="tab"
                    aria-selected={language === item.code}
                    onClick={() => setLanguage(item.code)}
                    className={`px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      language === item.code
                        ? 'bg-slate-200 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              data-testid="citizen-alert-preview"
              className="border border-slate-700 bg-[#0b0f17] p-4 text-sm text-slate-100 leading-relaxed"
            >
              {alertText}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-t border-slate-800 bg-[#0b1019]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-600 text-slate-100 hover:border-slate-400 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied Alert' : 'Copy Alert'}
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-600 text-slate-100 hover:border-slate-400 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download CSV
            </button>
          </div>

          <div className="flex items-center gap-2">
            {hazard.status !== 'Dispatched' && hazard.status !== 'Resolved' && (
              <button
                type="button"
                onClick={() => onUpdateStatus(hazard.id, 'Dispatched')}
                className="px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
              >
                Mark Dispatched
              </button>
            )}
            {hazard.status !== 'Resolved' && (
              <button
                type="button"
                onClick={() => onUpdateStatus(hazard.id, 'Resolved')}
                className="px-4 py-2 text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
              >
                Mark Resolved
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium border border-slate-700 text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
