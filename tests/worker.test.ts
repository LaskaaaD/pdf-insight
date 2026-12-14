import { afterEach, describe, expect, it, vi } from 'vitest';
import { analysisSchema } from '../shared/schema';
import worker, { MAX_BODY_BYTES, type Env } from '../worker/src/index';
import { completion, mockFetch } from './helpers';
import { sample } from './sample';

const ORIGIN = 'https://demo.example';

function env(allowed = true, overrides: Partial<Env> = {}): Env {
  return {
    LLM_API_KEY: 'test',
    LLM_BASE_URL: 'https://llm.test/v1',
    LLM_MODEL: 'm',
    ALLOWED_ORIGINS: `${ORIGIN}, `,
    RATE_LIMITER: { limit: async () => ({ success: allowed }) },
    GLOBAL_LIMITER: { limit: async () => ({ success: true }) },
    ...overrides,
  };
}

function post(body: string, origin: string | null = ORIGIN): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (origin) headers.Origin = origin;
  return new Request('https://api.test/api/analyze', { method: 'POST', headers, body });
}

const request = JSON.stringify({ fileName: 'a.pdf', pages: 1, text: 'Treść dokumentu.' });

afterEach(() => vi.unstubAllGlobals());

describe('Worker /api/analyze', () => {
  it('odrzuca obcy origin i brak originu, zanim wywoła AI', async () => {
    const fetch = mockFetch();
    expect((await worker.fetch(post(request, 'https://evil.example'), env())).status).toBe(403);
    expect((await worker.fetch(post(request, null), env())).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('obsługuje preflight tylko dla dozwolonego originu', async () => {
    const preflight = new Request('https://api.test/api/analyze', {
      method: 'OPTIONS',
      headers: { Origin: ORIGIN },
    });
    const response = await worker.fetch(preflight, env());
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  it.each([
    ['zły JSON', 'nie json', 400],
    ['pusty tekst', JSON.stringify({ fileName: 'a.pdf', pages: 1, text: ' ' }), 400],
    ['za duże body', 'x'.repeat(MAX_BODY_BYTES + 1), 413],
  ])('%s → %i bez wywołania AI', async (_name, body, status) => {
    const fetch = mockFetch();
    const response = await worker.fetch(post(body), env());
    expect(response.status).toBe(status);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('limit zapytań daje 429, a brak limitera blokuje usługę', async () => {
    expect((await worker.fetch(post(request), env(false))).status).toBe(429);
    const noLimiter = env(true, { RATE_LIMITER: undefined });
    expect((await worker.fetch(post(request), noLimiter)).status).toBe(503);
  });

  it('wspólny limit dla wszystkich IP blokuje przed wywołaniem AI', async () => {
    const fetch = mockFetch();
    const keys: string[] = [];
    const busy = env(true, {
      GLOBAL_LIMITER: {
        limit: async ({ key }) => {
          keys.push(key);
          return { success: false };
        },
      },
    });
    const response = await worker.fetch(post(request), busy);
    expect(response.status).toBe(429);
    expect(await response.text()).toContain('zbyt wiele zapytań');
    expect(keys).toEqual(['all']);
    expect(fetch).not.toHaveBeenCalled();
    const noGlobal = env(true, { GLOBAL_LIMITER: undefined });
    expect((await worker.fetch(post(request), noGlobal)).status).toBe(503);
  });

  it('zwraca zwalidowany wynik z nazwą pliku z zapytania', async () => {
    mockFetch(completion(JSON.stringify(sample)));
    const response = await worker.fetch(post(request), env());
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(analysisSchema.parse(body).document.fileName).toBe('a.pdf');
  });

  it('błąd AI to czytelny komunikat bez szczegółów dostawcy', async () => {
    mockFetch(completion('{}'), completion('{}'));
    const response = await worker.fetch(post(request), env());
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: expect.stringContaining('Spróbuj ponownie') });
  });

  it('health podaje wersję bez sprawdzania originu', async () => {
    const health = new Request('https://api.test/api/health');
    const response = await worker.fetch(health, env(true, { GIT_SHA: 'abc123' }));
    expect(await response.json()).toEqual({ ok: true, version: 'abc123' });
  });
});
