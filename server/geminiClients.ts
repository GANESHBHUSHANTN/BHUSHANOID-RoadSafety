import { GoogleGenAI } from '@google/genai';

const USER_AGENT_HEADERS = { 'User-Agent': 'aistudio-build' };

export const getApiKey = (): string => process.env.GEMINI_API_KEY?.trim() ?? '';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: USER_AGENT_HEADERS },
});

export const imageBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { timeout: 300_000, headers: USER_AGENT_HEADERS },
});

export const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { timeout: 300_000, headers: USER_AGENT_HEADERS },
});

export const decisionsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: USER_AGENT_HEADERS },
});

export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: USER_AGENT_HEADERS },
});

export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: USER_AGENT_HEADERS },
});
