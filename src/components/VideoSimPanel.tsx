import { useEffect, useState } from 'react';
import { Download, Film, Loader2 } from 'lucide-react';

export function VideoSimPanel() {
  const [prompt, setPrompt] = useState(
    'Aerial drone tracking shot of Bengaluru Outer Ring Road flyover at dusk during light monsoon rain, highlighting two-wheelers braking around a flooded left-lane pothole with reflective amber cones.'
  );
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [duration, setDuration] = useState('6s');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
    }
    try {
      const res = await fetch('/api/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), aspectRatio, duration }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError((data as { error?: string }).error || `Video generation returned HTTP ${res.status}.`);
      } else {
        const blob = await res.blob();
        setVideoUrl(URL.createObjectURL(blob));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error generating video.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 border border-slate-800 bg-[#0f1520] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-50">Scenario Video Generator</h3>
          <p className="text-xs text-slate-400 mt-1">
            Generates 720p corridor safety briefings via <span className="font-mono text-slate-200">gemini-omni-1.2-flash</span>. Requires a paid billing-enabled API key in Settings &gt; Secrets.
          </p>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Video scenario prompt</span>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={5}
            maxLength={1500}
            className="w-full bg-[#0b0f17] border border-slate-700 p-2.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
          />
        </label>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Aspect ratio</span>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
              className="w-full bg-[#0b0f17] border border-slate-700 px-2.5 py-1.5 text-slate-100"
            >
              <option value="16:9">16:9 Landscape</option>
              <option value="9:16">9:16 Vertical</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Duration</span>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="w-full bg-[#0b0f17] border border-slate-700 px-2.5 py-1.5 text-slate-100"
            >
              <option value="4s">4s</option>
              <option value="6s">6s</option>
              <option value="8s">8s</option>
              <option value="10s">10s</option>
            </select>
          </label>
        </div>

        <button
          type="button"
          disabled={loading || !prompt.trim()}
          onClick={handleGenerate}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
          {loading ? 'Rendering 720p Video...' : 'Generate Video Simulation'}
        </button>

        {error && (
          <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">{error}</div>
        )}
      </div>

      <div className="lg:col-span-7 border border-slate-800 bg-[#0f1520] p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-100">Output Preview</h4>
          {videoUrl && (
            <a
              href={videoUrl}
              download="bhushanoid-scenario.mp4"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-slate-700 text-slate-200 hover:border-amber-400"
            >
              <Download className="w-3.5 h-3.5" />
              Download MP4
            </a>
          )}
        </div>
        <div className="flex-1 min-h-[340px] border border-dashed border-slate-800 bg-[#0b0f17] flex items-center justify-center p-4">
          {videoUrl ? (
            <video src={videoUrl} controls className="max-h-[420px] w-full bg-black" />
          ) : (
            <p className="text-xs text-slate-500 text-center max-w-sm">
              Generated MP4 briefings appear here once rendered by <span className="font-mono text-slate-300">gemini-omni-1.2-flash</span>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
