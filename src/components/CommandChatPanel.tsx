import { useEffect, useRef, useState } from 'react';
import { Loader2, Send, Trash2 } from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  model?: string;
}

const CHAT_MODELS = [
  { id: 'gemini-helium', label: 'gemini-helium (General)' },
  { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (Fast)' },
  { id: 'gemini-4-neon', label: 'gemini-4-neon (Complex · Paid Key)' },
  { id: 'gemini-4-carbon', label: 'gemini-4-carbon (Deep Reasoning · Paid Key)' },
];

export function CommandChatPanel({ corridorContext }: { corridorContext: string }) {
  const [model, setModel] = useState('gemini-helium');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      model: 'gemini-helium',
      text: 'Command link ready. Ask about highest-risk Bengaluru ORR blackspots, PWD/BESCOM/Traffic Police dispatch order, IRC mitigation specs, or monsoon escalation plans.',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || loading) return;
    const history = messages.slice(1).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setDraft('');
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, message: text, history, corridorContext }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Chat returned HTTP ${res.status}.`);
      } else {
        setMessages((prev) => [...prev, { role: 'model', model: data.model, text: data.reply }]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error sending message.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border border-slate-800 bg-[#0f1520] flex flex-col h-[560px]">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-50">Gemini Road Safety Command Chat</h3>
          <p className="text-[11px] text-slate-400">Multi-turn engineering briefs grounded with live corridor KPIs</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="bg-[#0b0f17] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
          >
            {CHAT_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setMessages(messages.slice(0, 1));
              setError(null);
            }}
            className="p-1.5 border border-slate-700 text-slate-400 hover:text-slate-100 cursor-pointer"
            aria-label="Clear chat history"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`max-w-[85%] px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap border ${
              m.role === 'user'
                ? 'ml-auto bg-amber-500/15 border-amber-500/40 text-amber-50'
                : 'bg-[#0b0f17] border-slate-800 text-slate-200'
            }`}
          >
            {m.model && (
              <div className="text-[10px] font-mono text-slate-500 mb-1 uppercase">{m.model}</div>
            )}
            {m.text}
          </div>
        ))}
        {loading && (
          <div className="inline-flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Thinking ({model})...
          </div>
        )}
        {error && (
          <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">{error}</div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="p-3 border-t border-slate-800 flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend();
            }
          }}
          placeholder="Ask e.g. Which 3 junctions need immediate monsoon barricading?"
          className="flex-1 bg-[#0b0f17] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
        />
        <button
          type="button"
          disabled={loading || !draft.trim()}
          onClick={() => void handleSend()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          Send
        </button>
      </div>
    </div>
  );
}
