import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { LiveServerMessage, Modality } from '@google/genai';
import { WebSocketServer } from 'ws';
import {
  ai,
  audioAi,
  decisionsAi,
  getApiKey,
  imageBetaAi,
  liveAi,
  mediaBetaAi,
} from './server/geminiClients.ts';
import {
  createActionTicketForUser,
  createHazardReportForUser,
  deleteHazardReportForUser,
  getOrCreateUser,
  listActionTicketsForUid,
  listHazardReportsForUid,
} from './src/db/users.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
]);
const MAX_MEDIA_BASE64_LEN = 12 * 1024 * 1024;

const HAZARD_TYPES = [
  'Pothole',
  'Wrong-Side 2W',
  'Unmarked Speed Breaker',
  'Waterlogging',
  'Broken Streetlight',
  'Obscured Crossing',
] as const;

const LIGHTING_CONDITIONS = ['Daylight', 'Dusk', 'Night/Unlit'] as const;

const CHAT_MODELS = new Set([
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
]);

const app = express();
app.use(express.json({ limit: '16mb' }));

function extractErrorStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const rec = err as { status?: number; statusCode?: number };
    if (typeof rec.status === 'number' && rec.status >= 400 && rec.status <= 599) return rec.status;
    if (typeof rec.statusCode === 'number' && rec.statusCode >= 400 && rec.statusCode <= 599) return rec.statusCode;
  }
  const msg = err instanceof Error ? err.message : '';
  if (/403|PERMISSION_DENIED/i.test(msg)) return 403;
  if (/429|RESOURCE_EXHAUSTED/i.test(msg)) return 429;
  if (/400|INVALID_ARGUMENT/i.test(msg)) return 400;
  if (/404|NOT_FOUND/i.test(msg)) return 404;
  return 502;
}

function formatGeminiError(context: string, err: unknown): string {
  const raw = err instanceof Error ? err.message : `Unexpected error during ${context}.`;
  if (/429|RESOURCE_EXHAUSTED/i.test(raw)) {
    return `${context} failed (quota/tier limit): ${raw}. Paid-tier models require a billing-enabled API key in Settings > Secrets.`;
  }
  if (/403|API_KEY_INVALID|PERMISSION_DENIED/i.test(raw)) {
    return `${context} failed (authentication): ${raw}. Check your API key in Settings > Secrets.`;
  }
  return `${context} failed: ${raw}`;
}

app.get('/api/status', (_req, res) => {
  res.json({
    ok: true,
    geminiVisionConfigured: getApiKey().length > 0,
  });
});

// ── 1. Hazard Vision / Text Ingestion (gemini-helium) ───────────────────────
app.post('/api/analyze-hazard', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured in Settings > Secrets. Use "Parse with Local Rule Engine" or "Simulate Live Dashcam Detection" to continue without a key.',
    });
    return;
  }

  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';

  if (!description && !imageDataUrl) {
    res.status(400).json({ error: 'Provide either a scene description or a road hazard image.' });
    return;
  }
  if (description.length > 2000) {
    res.status(400).json({ error: 'Scene description must be 2,000 characters or fewer.' });
    return;
  }

  const contentBlocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  if (imageDataUrl) {
    const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl);
    if (!match) {
      res.status(400).json({ error: 'Invalid image format. Upload a PNG, JPEG, or WebP photo.' });
      return;
    }
    const mimeType = match[1].toLowerCase();
    const base64Data = match[2];
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({ error: 'Unsupported image MIME type. Use JPEG, PNG, or WebP.' });
      return;
    }
    if (base64Data.length > MAX_MEDIA_BASE64_LEN) {
      res.status(400).json({ error: 'Image is too large. Please upload a file under 8 MB.' });
      return;
    }
    contentBlocks.push({ type: 'image', mime_type: mimeType, data: base64Data });
  }

  contentBlocks.push({
    type: 'text',
    text: [
      'Analyze this Indian urban road safety report or dashcam frame for the Bengaluru Outer Ring Road (ORR) corridor.',
      description ? `Operator description: "${description}"` : 'Infer the hazard directly from the visual frame.',
      'Return a single structured JSON object classifying the primary road hazard.',
      'Choose realistic Bengaluru ORR coordinates near Hebbal (13.0358, 77.5971), Nagavara (13.0454, 77.6209), KR Puram (13.0022, 77.6845), Marathahalli (12.9569, 77.7011), Bellandur (12.9275, 77.6762), or Silk Board (12.9177, 77.6238).',
    ].join('\n'),
  });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a road safety engineer auditing Indian arterial corridors for two-wheeler and pedestrian (VRU) crash risks. Be concise, conservative, and exact with the schema.',
      input: contentBlocks,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            location_name: { type: 'string' },
            corridor_sector: { type: 'string' },
            lat: { type: 'number', minimum: 12.9, maximum: 13.065 },
            lng: { type: 'number', minimum: 77.58, maximum: 77.72 },
            hazard_type: { type: 'string', enum: [...HAZARD_TYPES] },
            severity: { type: 'integer', minimum: 1, maximum: 10 },
            vru_exposure: { type: 'number', minimum: 1.0, maximum: 2.5 },
            lighting_condition: { type: 'string', enum: [...LIGHTING_CONDITIONS] },
            monsoon_active: { type: 'boolean' },
            notes: { type: 'string' },
            confidence: { type: 'number', minimum: 0, maximum: 1 },
          },
          required: [
            'location_name',
            'corridor_sector',
            'lat',
            'lng',
            'hazard_type',
            'severity',
            'vru_exposure',
            'lighting_condition',
            'monsoon_active',
            'notes',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini Vision returned an empty response.' });
      return;
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const hazardType = HAZARD_TYPES.includes(parsed.hazard_type as (typeof HAZARD_TYPES)[number])
      ? (parsed.hazard_type as (typeof HAZARD_TYPES)[number])
      : 'Pothole';
    const lightingCondition = LIGHTING_CONDITIONS.includes(
      parsed.lighting_condition as (typeof LIGHTING_CONDITIONS)[number]
    )
      ? (parsed.lighting_condition as (typeof LIGHTING_CONDITIONS)[number])
      : 'Daylight';

    res.json({
      location_name:
        typeof parsed.location_name === 'string' && parsed.location_name.trim()
          ? parsed.location_name.trim()
          : 'Bengaluru ORR Segment',
      corridor_sector:
        typeof parsed.corridor_sector === 'string' && parsed.corridor_sector.trim()
          ? parsed.corridor_sector.trim()
          : 'Central ORR · Marathahalli',
      lat: Number.isFinite(Number(parsed.lat)) ? Math.min(13.065, Math.max(12.905, Number(parsed.lat))) : 12.9569,
      lng: Number.isFinite(Number(parsed.lng)) ? Math.min(77.72, Math.max(77.58, Number(parsed.lng))) : 77.7011,
      hazard_type: hazardType,
      severity: Number.isFinite(Number(parsed.severity)) ? Math.min(10, Math.max(1, Math.round(Number(parsed.severity)))) : 6,
      vru_exposure: Number.isFinite(Number(parsed.vru_exposure))
        ? Number(Math.min(2.5, Math.max(1.0, Number(parsed.vru_exposure))).toFixed(2))
        : 1.8,
      lighting_condition: lightingCondition,
      monsoon_active: Boolean(parsed.monsoon_active),
      notes:
        typeof parsed.notes === 'string' && parsed.notes.trim()
          ? parsed.notes.trim()
          : description || 'Structured hazard report parsed via Gemini Vision.',
      analysis_source: 'gemini-helium',
      confidence: Number.isFinite(Number(parsed.confidence))
        ? Number(Math.min(1, Math.max(0, Number(parsed.confidence))).toFixed(2))
        : 0.88,
    });
  } catch (err) {
    console.error('[BHUSHANOID] Gemini Vision error:', err);
    res.status(extractErrorStatus(err)).json({ error: formatGeminiError('Gemini Vision', err) });
  }
});

// ── 2. Decisions API Triage (gemini-decision-2 on v1beta) ───────────────────
app.post('/api/decide-hazard', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Add a key to run Decisions API triage.',
    });
    return;
  }

  const reportText = typeof req.body?.reportText === 'string' ? req.body.reportText.trim() : '';
  const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';

  if (!reportText && !imageDataUrl) {
    res.status(400).json({ error: 'Provide a hazard description or image to evaluate.' });
    return;
  }
  if (reportText.length > 4000) {
    res.status(400).json({ error: 'Report text must be 4,000 characters or fewer.' });
    return;
  }

  const inputBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string; resolution: 'low' | 'medium' }
  > = [];

  if (reportText) {
    inputBlocks.push({
      type: 'text',
      text: `Bengaluru ORR road hazard report:\n${reportText}\n`,
    });
  }
  if (imageDataUrl) {
    const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl);
    if (!match || !ALLOWED_IMAGE_MIMES.has(match[1].toLowerCase())) {
      res.status(400).json({ error: 'Invalid image format. Use JPEG, PNG, or WebP.' });
      return;
    }
    if (match[2].length > MAX_MEDIA_BASE64_LEN) {
      res.status(400).json({ error: 'Image must be under 8 MB.' });
      return;
    }
    inputBlocks.push({
      type: 'image',
      mime_type: match[1].toLowerCase(),
      data: match[2],
      resolution: 'medium',
    });
  }

  try {
    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-2',
      input: inputBlocks,
      questions: {
        is_fatal_vru_risk: {
          type: 'noul',
          instructions:
            'Does this report indicate an elevated risk of serious injury or fatality to two-wheeler riders or pedestrians within the next 24 hours?',
          criteria: {
            true_description: 'Deep potholes, wrong-side vehicles, severe waterlogging, unlit crossings, or obscured blind spots endangering VRUs.',
            false_description: 'Minor cosmetic wear, routine traffic delay, or non-safety complaint.',
          },
        },
        requires_immediate_barricade: {
          type: 'noul',
          instructions: 'Does this hazard require immediate physical cones, barricading, or traffic police diversion before permanent repair?',
        },
        assigned_agency: {
          type: 'choice',
          instructions: 'Which municipal agency owns primary remediation for this road hazard?',
          criteria: {
            pwd: 'Potholes, broken asphalt, unmarked speed breakers, drainage/waterlogging civil works.',
            traffic_police: 'Wrong-side driving, illegal parking, signal failure, enforcement, obscured crossings.',
            bescom_lighting: 'Broken streetlights, dark unlit stretches, exposed electrical poles or cables.',
            other: 'Outside these three municipal agencies or insufficient information.',
          },
        },
        urgency_level: {
          type: 'score',
          instructions: 'Rate the dispatch urgency of this road hazard on an ordered scale from lowest to highest.',
          criteria: [
            'Routine monitoring: schedule in monthly maintenance cycle.',
            'Standard repair: resolve within 72 hours.',
            'High priority: resolve within 24 hours with warning signage.',
            'Emergency blackspot: immediate field dispatch within 4 hours.',
          ],
        },
      },
    });

    if (!result.answers) {
      res.status(400).json({
        error: 'Decisions API did not return answers for this input.',
        prompt_feedback: result.prompt_feedback,
      });
      return;
    }

    res.json({
      model: 'gemini-decision-2',
      answers: result.answers,
    });
  } catch (err) {
    console.error('[BHUSHANOID] Decisions API error:', err);
    res.status(extractErrorStatus(err)).json({ error: formatGeminiError('Decisions API', err) });
  }
});

// ── 3. Editable Layered SVG (gemini-nano-banana-3 on v1beta) ────────────────
app.post('/api/generate-layered-svg', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Add a paid API key to generate layered SVGs.',
    });
    return;
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Describe the road diagram or schematic to generate.' });
    return;
  }
  if (prompt.length > 1500) {
    res.status(400).json({ error: 'Prompt must be 1,500 characters or fewer.' });
    return;
  }

  const input: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [
    { type: 'text', text: prompt },
  ];

  if (imageDataUrl) {
    const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl);
    if (!match || !ALLOWED_IMAGE_MIMES.has(match[1].toLowerCase())) {
      res.status(400).json({ error: 'Invalid reference image. Use JPEG, PNG, or WebP.' });
      return;
    }
    input.unshift({
      type: 'image',
      mime_type: match[1].toLowerCase(),
      data: match[2],
    });
  }

  try {
    const interaction = await imageBetaAi.interactions.create({
      model: 'gemini-nano-banana-3',
      input,
      generation_config: {
        image_config: { task: 'svg_layering' },
        thinking_level: 'medium',
      },
      response_format: {
        type: 'image',
        aspect_ratio: '16:9',
        image_size: '1K',
      },
      store: false,
    });

    let svgMarkup = '';
    let previewDataUrl = '';
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'image' && block.data) {
            if (block.mime_type === 'image/svg+xml') {
              svgMarkup = Buffer.from(block.data, 'base64').toString('utf-8');
            } else if (!previewDataUrl) {
              previewDataUrl = `data:${block.mime_type || 'image/png'};base64,${block.data}`;
            }
          }
        }
      }
    }

    if (!svgMarkup) {
      res.status(502).json({
        error: `No SVG layer block returned by gemini-nano-banana-3 (status: ${interaction.status ?? 'unknown'}).`,
      });
      return;
    }

    res.json({
      model: 'gemini-nano-banana-3',
      svg: svgMarkup,
      previewDataUrl: previewDataUrl || undefined,
    });
  } catch (err) {
    console.error('[BHUSHANOID] Layered SVG error:', err);
    res.status(extractErrorStatus(err)).json({ error: formatGeminiError('Layered SVG (gemini-nano-banana-3)', err) });
  }
});

// ── 4. Audio Transcription (gemini-3.5-transcribe on v1beta) ────────────────
app.post('/api/transcribe-audio', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Add a key to transcribe audio.',
    });
    return;
  }

  const audioDataUrl = typeof req.body?.audioDataUrl === 'string' ? req.body.audioDataUrl.trim() : '';
  const match = /^data:(audio\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(audioDataUrl);
  if (!match) {
    res.status(400).json({ error: 'Invalid audio payload. Upload MP3, WAV, WebM, OGG, or M4A audio.' });
    return;
  }

  let mimeType = match[1].toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
    res.status(400).json({ error: `Unsupported audio MIME type: ${mimeType}` });
    return;
  }
  if (mimeType === 'audio/mp3') mimeType = 'audio/mpeg';
  if (mimeType === 'audio/x-wav' || mimeType === 'audio/wave') mimeType = 'audio/wav';

  const base64Audio = match[2];
  if (base64Audio.length > MAX_MEDIA_BASE64_LEN) {
    res.status(400).json({ error: 'Audio file is too large. Please keep clips under 8 MB.' });
    return;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: base64Audio,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: 'Transcribe this road-safety field voice note verbatim (preserving Indian road/junction names like Hebbal, Nagavara, Silk Board, Marathahalli, Bellandur, KR Puram, BESCOM, PWD).',
        },
      ],
      store: false,
    });

    const transcript = interaction.output_text?.trim() ?? '';
    if (!transcript) {
      res.status(502).json({ error: 'Transcription returned empty text.' });
      return;
    }

    res.json({
      model: 'gemini-3.5-transcribe',
      transcript,
    });
  } catch (err) {
    console.error('[BHUSHANOID] Audio transcription error:', err);
    res.status(extractErrorStatus(err)).json({ error: formatGeminiError('Audio transcription', err) });
  }
});

// ── 5. Multi-turn Gemini Command Chatbot ────────────────────────────────────
app.post('/api/chat', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Add a key to use the command chat.',
    });
    return;
  }

  const rawModel = typeof req.body?.model === 'string' ? req.body.model.trim() : 'gemini-helium';
  const model = CHAT_MODELS.has(rawModel) ? rawModel : 'gemini-helium';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const historyRaw = Array.isArray(req.body?.history) ? req.body.history : [];
  const corridorContext = typeof req.body?.corridorContext === 'string' ? req.body.corridorContext.slice(0, 3000) : '';

  if (!message) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }
  if (message.length > 4000) {
    res.status(400).json({ error: 'Message must be 4,000 characters or fewer.' });
    return;
  }

  const inputSteps: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  for (const item of historyRaw.slice(-20)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if (typeof text !== 'string' || !text.trim()) continue;
    if (role === 'user') {
      inputSteps.push({ type: 'user_input', content: [{ type: 'text', text: text.slice(0, 3000) }] });
    } else if (role === 'model') {
      inputSteps.push({ type: 'model_output', content: [{ type: 'text', text: text.slice(0, 3000) }] });
    }
  }

  inputSteps.push({
    type: 'user_input',
    content: [{ type: 'text', text: message }],
  });

  const systemInstruction = [
    'You are the BHUSHANOID Road Safety Systems Architect advising traffic police, PWD, and BESCOM engineers on Bengaluru Outer Ring Road (ORR).',
    'Risk formula: min(100, round(severity * vru_exposure * condition_multiplier * 4)) where Night/Unlit=1.35x and Monsoon=1.25x.',
    'Keep responses concise, concrete, and actionable with Indian road safety terminology (VRU, IRC codes, blackspots, barricading, SLA).',
    corridorContext ? `Live corridor snapshot:\n${corridorContext}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input: inputSteps,
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: `${model} returned an empty response.` });
      return;
    }

    res.json({
      model,
      reply,
    });
  } catch (err) {
    console.error('[BHUSHANOID] Chat error:', err);
    res.status(extractErrorStatus(err)).json({ error: formatGeminiError(`Chat (${model})`, err) });
  }
});

// ── 6. Video Generation (gemini-omni-1.2-flash on v1beta) ───────────────────
app.post('/api/generate-video', async (req, res) => {
  if (!getApiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets. A paid billing-enabled API key is required for gemini-omni-1.2-flash.',
    });
    return;
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
  const duration = typeof req.body?.duration === 'string' && /^(?:[3-9]|1[0-5])s$/.test(req.body.duration)
    ? req.body.duration
    : '6s';

  if (!prompt) {
    res.status(400).json({ error: 'Enter a scenario prompt to generate a video simulation.' });
    return;
  }
  if (prompt.length > 1500) {
    res.status(400).json({ error: 'Video prompt must be 1,500 characters or fewer.' });
    return;
  }

  try {
    const interaction = await mediaBetaAi.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: prompt,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
          duration,
          resolution: '720p',
        },
      },
      { timeout: 300_000 }
    );

    const videoPart = interaction.output_video;
    let videoBuffer: Buffer;
    const mimeType = videoPart?.mime_type || 'video/mp4';

    if (videoPart?.data) {
      videoBuffer = Buffer.from(videoPart.data, 'base64');
    } else if (videoPart?.uri) {
      const parsedUri = new URL(videoPart.uri);
      if (
        parsedUri.protocol !== 'https:' ||
        parsedUri.hostname !== 'generativelanguage.googleapis.com'
      ) {
        throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
      }
      const upstream = await fetch(parsedUri, {
        headers: { 'x-goog-api-key': getApiKey() },
      });
      if (!upstream.ok) {
        throw new Error(`Video download failed: HTTP ${upstream.status}`);
      }
      videoBuffer = Buffer.from(await upstream.arrayBuffer());
    } else {
      throw new Error(`No video output returned (status: ${interaction.status ?? 'unknown'})`);
    }

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(videoBuffer.length));
    res.send(videoBuffer);
  } catch (err) {
    console.error('[BHUSHANOID] Video generation error:', err);
    res.status(extractErrorStatus(err)).json({ error: formatGeminiError('Video generation (gemini-omni-1.2-flash)', err) });
  }
});

// ── 7. Cloud SQL Protected Routes (Firebase Auth Bearer verification) ───────
app.get('/api/db/records', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    await getOrCreateUser(uid, email, name);
    const [hazards, tickets] = await Promise.all([
      listHazardReportsForUid(uid),
      listActionTicketsForUid(uid),
    ]);
    res.json({ hazards, tickets });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load database records.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/db/hazards', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const dbUser = await getOrCreateUser(uid, email, name);
    const b = req.body ?? {};
    const hazardType = HAZARD_TYPES.includes(b.hazardType) ? String(b.hazardType) : 'Pothole';
    const lighting = LIGHTING_CONDITIONS.includes(b.lightingCondition) ? String(b.lightingCondition) : 'Daylight';
    const row = await createHazardReportForUser(dbUser.id, {
      hazardCode: String(b.hazardCode || 'HZ-NEW').slice(0, 32),
      locationName: String(b.locationName || 'Bengaluru ORR').slice(0, 140),
      corridorSector: String(b.corridorSector || 'Central ORR').slice(0, 100),
      lat: Number.isFinite(Number(b.lat)) ? Number(b.lat) : 12.9569,
      lng: Number.isFinite(Number(b.lng)) ? Number(b.lng) : 77.7011,
      hazardType,
      severity: Math.min(10, Math.max(1, Math.round(Number(b.severity) || 5))),
      vruExposure: Math.min(2.5, Math.max(1.0, Number(b.vruExposure) || 1.5)),
      lightingCondition: lighting,
      monsoonActive: Boolean(b.monsoonActive),
      status: ['Open', 'Dispatched', 'Resolved'].includes(b.status) ? String(b.status) : 'Open',
      source: String(b.source || 'Manual Ingestion').slice(0, 60),
      notes: String(b.notes || '').slice(0, 1000),
      riskScore: Math.min(100, Math.max(0, Math.round(Number(b.riskScore) || 50))),
    });
    res.status(201).json({ hazard: row });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save hazard report.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/db/hazards/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record id.' });
    return;
  }
  try {
    const dbUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
    const deleted = await deleteHazardReportForUser(dbUser.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Hazard report not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete hazard report.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/db/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : undefined
    );
    const b = req.body ?? {};
    const row = await createActionTicketForUser(dbUser.id, {
      ticketId: String(b.ticketId || 'BH-BLR-2026-0000').slice(0, 60),
      hazardCode: String(b.hazardCode || 'HZ-000').slice(0, 32),
      locationName: String(b.locationName || 'Bengaluru ORR').slice(0, 140),
      assignedAgency: String(b.assignedAgency || 'PWD').slice(0, 60),
      riskScore: Math.min(100, Math.max(0, Math.round(Number(b.riskScore) || 50))),
      status: ['Open', 'Dispatched', 'Resolved'].includes(b.status) ? String(b.status) : 'Dispatched',
      summary: String(b.summary || '').slice(0, 1000),
    });
    res.status(201).json({ ticket: row });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save action ticket.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);

  // Live audio transcription WebSocket bridge (gemini-3.5-transcribe-live on v1beta)
  const wss = new WebSocketServer({ server, path: '/api/live-transcribe' });
  wss.on('connection', async (clientWs) => {
    if (!getApiKey()) {
      clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' }));
      clientWs.close();
      return;
    }

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      session = await liveAi.live.connect({
        model: 'gemini-3.5-transcribe-live',
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: [],
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== 1) return;
            const content = message.serverContent;
            if (content?.interimInputTranscription?.text) {
              clientWs.send(JSON.stringify({ interimTranscript: content.interimInputTranscription.text }));
            }
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ transcript: content.inputTranscription.text }));
            }
          },
          onerror: (e) => {
            if (clientWs.readyState === 1) {
              clientWs.send(JSON.stringify({ error: `Live transcription error: ${String(e)}` }));
            }
          },
          onclose: () => {
            if (clientWs.readyState === 1) clientWs.close();
          },
        },
      });
    } catch (err) {
      if (clientWs.readyState === 1) {
        clientWs.send(JSON.stringify({ error: formatGeminiError('Live transcription', err) }));
      }
      clientWs.close();
      return;
    }

    clientWs.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString()) as { audio?: unknown };
        if (typeof parsed.audio === 'string' && parsed.audio.length > 0 && session) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // Ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Already closed
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BHUSHANOID server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BHUSHANOID server:', err);
  process.exit(1);
});
