import {
  analyzeRequestSchema,
  MAX_IMAGE_CHARS,
  MAX_SCANNED_PAGES,
  MAX_TEXT_CHARS,
} from '../../shared/schema';
import { analyzeDocument } from './analyze';
import { LlmError } from './llm';

export interface Env {
  LLM_API_KEY: string;
  LLM_BASE_URL: string;
  LLM_MODEL: string;
  ALLOWED_ORIGINS: string;
  RATE_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

// Zapas na polskie znaki (2 bajty w UTF-8) i opakowanie JSON.
const MAX_BODY_BYTES = MAX_TEXT_CHARS * 3 + MAX_SCANNED_PAGES * MAX_IMAGE_CHARS;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? '';
    const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
    if (!allowed.includes(origin)) return reply(403, { error: 'Niedozwolone źródło.' });

    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/api/analyze') {
      return reply(404, { error: 'Nie znaleziono.' }, cors);
    }

    const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
    if (env.RATE_LIMITER && !(await env.RATE_LIMITER.limit({ key: ip })).success) {
      return reply(429, { error: 'Za dużo zapytań. Poczekaj minutę.' }, cors);
    }

    const tooLarge = () => reply(413, { error: 'Dokument jest za duży.' }, cors);
    if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) return tooLarge();
    const body = await request.text();
    if (body.length > MAX_BODY_BYTES) return tooLarge();

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return reply(400, { error: 'Niepoprawne zapytanie.' }, cors);
    }
    const input = analyzeRequestSchema.safeParse(json);
    if (!input.success) {
      return reply(400, { error: 'Niepoprawne dane albo dokument jest za długi.' }, cors);
    }

    try {
      const config = { apiKey: env.LLM_API_KEY, baseUrl: env.LLM_BASE_URL, model: env.LLM_MODEL };
      return reply(200, await analyzeDocument(config, input.data), cors);
    } catch (error) {
      const message =
        error instanceof LlmError ? error.message : 'Analiza nie powiodła się. Spróbuj ponownie.';
      return reply(502, { error: message }, cors);
    }
  },
};

function reply(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}
