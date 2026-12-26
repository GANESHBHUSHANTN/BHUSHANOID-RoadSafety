import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, Mic, MicOff, Upload } from 'lucide-react';

interface TranscribePanelProps {
  onSendToTriage: (transcript: string) => void;
}

function pcmFloat32ToBase64(input: Float32Array): string {
  const buf = new ArrayBuffer(input.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < input.length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function TranscribePanel({ onSendToTriage }: TranscribePanelProps) {
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [uploading, setUploading] = useState(false);
  const [liveActive, setLiveActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);

  const stopLive = () => {
    try {
      processorRef.current?.disconnect();
      processorRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      void audioCtxRef.current?.close();
      audioCtxRef.current = null;
      wsRef.current?.close();
      wsRef.current = null;
    } catch {
      // Ignore cleanup errors
    }
    setLiveActive(false);
    setInterim('');
  };

  useEffect(() => () => stopLive(), []);

  const handleAudioUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Read failed')));
        reader.onerror = () => reject(new Error('Failed to read audio file'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/transcribe-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioDataUrl: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Transcription returned HTTP ${res.status}.`);
      } else {
        setTranscript((prev) => (prev ? `${prev}\n${data.transcript}` : data.transcript));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audio transcription failed.');
    } finally {
      setUploading(false);
    }
  };

  const startLive = async () => {
    setError(null);
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live-transcribe`);
      wsRef.current = ws;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      source.connect(processor);
      processor.connect(audioCtx.destination);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            transcript?: string;
            interimTranscript?: string;
            error?: string;
          };
          if (msg.error) {
            setError(msg.error);
            stopLive();
            return;
          }
          if (msg.interimTranscript) setInterim(msg.interimTranscript);
          if (msg.transcript) {
            setInterim('');
            setTranscript((prev) => (prev ? `${prev} ${msg.transcript}` : msg.transcript!));
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => {
        setError('Live transcription WebSocket connection failed.');
        stopLive();
      };

      ws.onclose = () => {
        setLiveActive(false);
      };

      processor.onaudioprocess = (e) => {
        if (ws.readyState === WebSocket.OPEN) {
          const base64 = pcmFloat32ToBase64(e.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ audio: base64 }));
        }
      };

      setLiveActive(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start microphone transcription.');
      stopLive();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 border border-slate-800 bg-[#0f1520] p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-50">
            Field Audio Transcription
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Transcribe recorded patrol voice notes via <span className="font-mono text-slate-200">gemini-3.5-transcribe</span> or stream live microphone speech via <span className="font-mono text-slate-200">gemini-3.5-transcribe-live</span>.
          </p>
        </div>

        <div className="space-y-2 border border-slate-800 bg-[#0b0f17] p-4">
          <div className="text-xs font-medium text-slate-200">Upload recorded audio clip</div>
          <label className="inline-flex items-center gap-2 px-3 py-2 text-xs border border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            {uploading ? 'Transcribing...' : 'Choose MP3 / WAV / WebM'}
            <input
              type="file"
              accept="audio/*"
              disabled={uploading}
              onChange={(e) => handleAudioUpload(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>
        </div>

        <div className="space-y-2 border border-slate-800 bg-[#0b0f17] p-4">
          <div className="text-xs font-medium text-slate-200">Live patrol radio / mic stream</div>
          <button
            type="button"
            onClick={liveActive ? stopLive : startLive}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer ${
              liveActive
                ? 'bg-red-500 text-white hover:bg-red-400'
                : 'bg-slate-100 text-slate-950 hover:bg-amber-400'
            }`}
          >
            {liveActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {liveActive ? 'Stop Live Transcription' : 'Start Live Mic Stream'}
          </button>
          <p className="text-[11px] text-slate-500">
            Streams 16 kHz PCM over WebSocket with automatic language detection (English, Hindi, Kannada).
          </p>
        </div>

        {error && (
          <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            {error}
          </div>
        )}
      </div>

      <div className="lg:col-span-7 border border-slate-800 bg-[#0f1520] p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-100">Transcript</h4>
          <button
            type="button"
            onClick={() => {
              setTranscript('');
              setInterim('');
            }}
            className="text-xs text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            Clear
          </button>
        </div>

        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          rows={10}
          placeholder="Transcribed field audio appears here..."
          className="w-full flex-1 bg-[#0b0f17] border border-slate-700 p-3 text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-amber-500"
        />
        {interim && (
          <div className="text-xs font-mono text-amber-300 border border-amber-500/30 bg-amber-500/10 px-3 py-1.5">
            Interim: {interim}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={!transcript.trim()}
            onClick={() => onSendToTriage(transcript.trim())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
          >
            Send to Decisions Triage
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
