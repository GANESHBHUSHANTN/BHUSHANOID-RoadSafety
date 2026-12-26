import { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';

interface LayerItem {
  id: string;
  label: string;
  visible: boolean;
  colorAttr?: 'fill' | 'stroke';
  colorValue?: string;
}

const STARTER_JUNCTION_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
  <g id="layer-backdrop" data-layer-name="Road Base">
    <rect x="0" y="0" width="800" height="450" fill="#111827"/>
    <rect x="0" y="165" width="800" height="120" fill="#1f2937"/>
    <rect x="340" y="0" width="120" height="450" fill="#1f2937"/>
  </g>
  <g id="layer-markings" data-layer-name="Lane Markings">
    <line x1="0" y1="225" x2="800" y2="225" stroke="#f59e0b" stroke-width="4" stroke-dasharray="18 12"/>
    <line x1="400" y1="0" x2="400" y2="450" stroke="#e2e8f0" stroke-width="3" stroke-dasharray="14 10"/>
  </g>
  <g id="layer-hazards" data-layer-name="Critical Blackspots">
    <circle cx="315" cy="252" r="24" fill="#ef4444" fill-opacity="0.35" stroke="#ef4444" stroke-width="3"/>
    <circle cx="485" cy="195" r="18" fill="#f59e0b" fill-opacity="0.35" stroke="#f59e0b" stroke-width="3"/>
  </g>
  <g id="layer-labels" data-layer-name="Callout Labels">
    <text x="90" y="315" fill="#f8fafc" font-size="16" font-family="sans-serif">Hebbal Ramp Pothole Zone</text>
    <text x="515" y="180" fill="#fde68a" font-size="15" font-family="sans-serif">Wrong-Side 2W Merge</text>
    <text x="36" y="48" fill="#e2e8f0" font-size="22" font-weight="bold" font-family="sans-serif">ORR Junction Schematic</text>
  </g>
</svg>`;

function normalizeHex(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return undefined;
}

function parseSvgLayers(svgText: string): {
  layers: LayerItem[];
  texts: Array<{ idx: number; value: string }>;
} {
  if (typeof DOMParser === 'undefined') return { layers: [], texts: [] };
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const root = doc.querySelector('svg');
  if (!root) return { layers: [], texts: [] };

  const groups = Array.from(root.querySelectorAll(':scope > g'));
  const layers: LayerItem[] = groups.map((g, i) => {
    const fillHex = normalizeHex(g.querySelector('[fill]:not([fill="none"])')?.getAttribute('fill') ?? null);
    const strokeHex = normalizeHex(g.querySelector('[stroke]:not([stroke="none"])')?.getAttribute('stroke') ?? null);
    const colorAttr: 'fill' | 'stroke' | undefined = fillHex ? 'fill' : strokeHex ? 'stroke' : undefined;
    const colorValue = fillHex ?? strokeHex;
    return {
      id: g.getAttribute('id') || `layer-${i}`,
      label: g.getAttribute('data-layer-name') || g.getAttribute('id') || `Layer ${i + 1}`,
      visible: g.getAttribute('display') !== 'none',
      colorAttr,
      colorValue,
    };
  });

  const texts = Array.from(root.querySelectorAll('text')).map((t, idx) => ({
    idx,
    value: t.textContent ?? '',
  }));

  return { layers, texts };
}

function mutateSvg(svgText: string, fn: (root: SVGSVGElement) => void): string {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const root = doc.querySelector('svg');
  if (!root) return svgText;
  fn(root);
  return new XMLSerializer().serializeToString(root);
}

export function SvgLayersPanel() {
  const [prompt, setPrompt] = useState(
    'Clean technical top-down schematic of a Bengaluru Outer Ring Road flyover junction showing lane markings, crosswalks, pothole hazard zone, and callout labels.'
  );
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [canvasMode, setCanvasMode] = useState<'svg' | 'preview'>('svg');
  const [svgCode, setSvgCode] = useState(STARTER_JUNCTION_SVG);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sanitizedSvg = useMemo(
    () => DOMPurify.sanitize(svgCode, { USE_PROFILES: { svg: true } }),
    [svgCode]
  );
  const parsed = useMemo(() => parseSvgLayers(sanitizedSvg), [sanitizedSvg]);

  const handleReferenceImage = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/generate-layered-svg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          ...(imageDataUrl ? { imageDataUrl } : {}),
        }),
      });
      const data = (await res.json()) as { svg?: string; previewDataUrl?: string; error?: string };
      if (!res.ok) {
        setError(data.error || `Layered SVG generation returned HTTP ${res.status}.`);
      } else if (typeof data.svg === 'string') {
        setSvgCode(data.svg);
        setPreviewDataUrl(data.previewDataUrl ?? null);
        setCanvasMode('svg');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate layered SVG.');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadSvg = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    setSvgCode(text);
    setPreviewDataUrl(null);
    setCanvasMode('svg');
    setError(null);
  };

  const toggleLayer = (idx: number) => {
    setSvgCode((prev) =>
      mutateSvg(prev, (root) => {
        const g = root.querySelectorAll(':scope > g')[idx];
        if (!g) return;
        g.setAttribute('display', g.getAttribute('display') === 'none' ? 'inline' : 'none');
      })
    );
  };

  const moveLayer = (idx: number, dir: -1 | 1) => {
    setSvgCode((prev) =>
      mutateSvg(prev, (root) => {
        const groups = Array.from(root.querySelectorAll(':scope > g'));
        const target = idx + dir;
        if (target < 0 || target >= groups.length) return;
        const a = groups[idx];
        const b = groups[target];
        if (dir < 0) root.insertBefore(a, b);
        else root.insertBefore(b, a);
      })
    );
  };

  const updateLayerColor = (idx: number, colorAttr: 'fill' | 'stroke', color: string) => {
    setSvgCode((prev) =>
      mutateSvg(prev, (root) => {
        const g = root.querySelectorAll(':scope > g')[idx];
        if (!g) return;
        const target =
          colorAttr === 'fill'
            ? g.querySelector('[fill]:not([fill="none"])')
            : g.querySelector('[stroke]:not([stroke="none"])');
        if (target) target.setAttribute(colorAttr, color);
      })
    );
  };

  const updateTextLabel = (textIdx: number, value: string) => {
    setSvgCode((prev) =>
      mutateSvg(prev, (root) => {
        const t = root.querySelectorAll('text')[textIdx];
        if (t) t.textContent = value;
      })
    );
  };

  const handleExportSvg = () => {
    const blob = new Blob([sanitizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bhushanoid-corridor-layers.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    setSvgCode(STARTER_JUNCTION_SVG);
    setPreviewDataUrl(null);
    setCanvasMode('svg');
    setError(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-4 border border-slate-800 bg-[#0f1520] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-50">Editable Layered SVG Studio</h3>
          <p className="text-xs text-slate-400 mt-1">
            Generate layered vector diagrams with{' '}
            <span className="font-mono text-slate-200">gemini-nano-banana-3</span> (requires a paid
            API key in Settings &gt; Secrets), or import and edit any SVG directly.
          </p>
        </div>

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          className="w-full bg-[#0b0f17] border border-slate-700 p-2.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading || !prompt.trim()}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            Generate Layered SVG
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer">
            <ImageIcon className="w-3.5 h-3.5" />
            {imageDataUrl ? 'Ref Attached' : 'Ref Image'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => handleReferenceImage(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import SVG
            <input
              type="file"
              accept=".svg,image/svg+xml"
              onChange={(e) => void handleUploadSvg(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>
        </div>

        {imageDataUrl && (
          <div className="flex items-center justify-between text-[11px] text-slate-300 border border-slate-800 bg-[#0b0f17] px-2.5 py-1.5">
            <span className="truncate">Reference image ready for layering</span>
            <button
              type="button"
              onClick={() => setImageDataUrl('')}
              className="text-amber-300 hover:text-amber-200 cursor-pointer shrink-0 ml-2"
            >
              Clear
            </button>
          </div>
        )}

        {error && (
          <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        <div className="border-t border-slate-800 pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              Layers ({parsed.layers.length})
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
          {parsed.layers.length === 0 ? (
            <p className="text-[11px] text-slate-500">No top-level &lt;g&gt; layers detected.</p>
          ) : (
            <div className="space-y-1.5">
              {parsed.layers.map((layer, idx) => (
                <div
                  key={layer.id}
                  className="flex items-center justify-between gap-2 border border-slate-800 bg-[#0b0f17] px-2.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleLayer(idx)}
                    className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer min-w-0 truncate"
                  >
                    {layer.visible ? (
                      <Eye className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                    <span className="truncate">{layer.label}</span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {layer.colorAttr && layer.colorValue && (
                      <input
                        type="color"
                        value={layer.colorValue}
                        onChange={(e) => updateLayerColor(idx, layer.colorAttr!, e.target.value)}
                        title={`Edit ${layer.colorAttr} color for ${layer.label}`}
                        aria-label={`Color for ${layer.label}`}
                        className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => moveLayer(idx, -1)}
                      className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Move layer up"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(idx, 1)}
                      className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                      aria-label="Move layer down"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {parsed.texts.length > 0 && (
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-medium text-slate-300">Editable Callout Text</div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {parsed.texts.map((t) => (
                <input
                  key={t.idx}
                  type="text"
                  value={t.value}
                  onChange={(e) => updateTextLabel(t.idx, e.target.value)}
                  className="w-full bg-[#0b0f17] border border-slate-700 px-2.5 py-1 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-8 border border-slate-800 bg-[#0f1520] p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h4 className="text-sm font-semibold text-slate-100">Sanitized Vector Canvas</h4>
            {previewDataUrl && (
              <div className="flex items-center border border-slate-700 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCanvasMode('svg')}
                  className={`px-2 py-0.5 cursor-pointer ${
                    canvasMode === 'svg' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                  }`}
                >
                  SVG Layers
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasMode('preview')}
                  className={`px-2 py-0.5 cursor-pointer ${
                    canvasMode === 'preview' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                  }`}
                >
                  PNG Preview
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export .svg
          </button>
        </div>

        {canvasMode === 'preview' && previewDataUrl ? (
          <div className="flex-1 min-h-[380px] bg-[#0b0f17] border border-slate-800 flex items-center justify-center p-4 overflow-auto">
            <img src={previewDataUrl} alt="Generated diagram preview" className="max-w-full max-h-[460px]" />
          </div>
        ) : (
          <div
            className="flex-1 min-h-[380px] bg-[#0b0f17] border border-slate-800 flex items-center justify-center p-4 overflow-auto [&>svg]:max-w-full [&>svg]:h-auto"
            dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
          />
        )}
      </div>
    </div>
  );
}
