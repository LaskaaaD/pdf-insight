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
  LLM_SERVICE_TIER?: string;
  ALLOWED_ORIGINS: string;
  /** Commit, z którego wdrożono Workera (ustawiany przy deployu). */
  GIT_SHA?: string;
  RATE_LIMITER?: Limiter;
  /** Wspólny limit dla wszystkich adresów: chroni budżet przed zapytaniami z wielu IP. */
  GLOBAL_LIMITER?: Limiter;
}

interface Limiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

// Zapas na polskie znaki (do 3 bajtów w UTF-8) i opakowanie JSON.
export const MAX_BODY_BYTES = MAX_TEXT_CHARS * 3 + MAX_SCANNED_PAGES * MAX_IMAGE_CHARS + 10_000;

const BASE_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    // Publiczny i tani: pokazuje tylko, który commit działa. Bez AI i bez sekretów.
    if (request.method === 'GET' && path === '/api/health') {
      return reply(200, { ok: true, version: env.GIT_SHA ?? 'dev' });
    }

    const origin = request.headers.get('Origin') ?? '';
    const allowed = (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    if (!origin || !allowed.includes(origin)) return reply(403, { error: 'Niedozwolone źródło.' });

    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST' || path !== '/api/analyze') {
      return reply(404, { error: 'Nie znaleziono.' }, cors);
    }

    // Bez limitera nie wpuszczamy nikogo do płatnego API.
    if (!env.RATE_LIMITER || !env.GLOBAL_LIMITER) {
      return reply(503, { error: 'Usługa jest chwilowo niedostępna.' }, cors);
    }
    const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
    if (!(await env.RATE_LIMITER.limit({ key: ip })).success) {
      return reply(429, { error: 'Za dużo zapytań. Poczekaj minutę.' }, cors);
    }
    if (!(await env.GLOBAL_LIMITER.limit({ key: 'all' })).success) {
      return reply(429, { error: 'Demo ma teraz zbyt wiele zapytań. Spróbuj za minutę.' }, cors);
    }

    const tooLarge = () => reply(413, { error: 'Dokument jest za duży.' }, cors);
    if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) return tooLarge();
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > MAX_BODY_BYTES) return tooLarge();

    let json: unknown;
    try {
      json = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return reply(400, { error: 'Niepoprawne zapytanie.' }, cors);
    }
    const input = analyzeRequestSchema.safeParse(json);
    if (!input.success) {
      return reply(400, { error: 'Niepoprawne dane albo dokument jest za długi.' }, cors);
    }

    try {
      const config = {
        apiKey: env.LLM_API_KEY,
        baseUrl: env.LLM_BASE_URL,
        model: env.LLM_MODEL,
        serviceTier: env.LLM_SERVICE_TIER,
      };
      return reply(200, await analyzeDocument(config, input.data), cors);
    } catch (error) {
      if (error instanceof LlmError) return reply(error.status, { error: error.message }, cors);
      return reply(502, { error: 'Analiza nie powiodła się. Spróbuj ponownie.' }, cors);
    }
  },
};

function reply(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...headers },
  });
}
