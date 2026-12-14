import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_FILE_BYTES } from '../shared/schema';
import { hasPdfSignature, validateFile } from '../src/lib/validateFile';
import { mockFetch } from './helpers';
import { sample } from './sample';

describe('validateFile', () => {
  const pdf = (size: number) => ({ name: 'a.pdf', type: 'application/pdf', size });

  it('przyjmuje dokładnie 10 MB i odrzuca 1 bajt więcej', () => {
    expect(validateFile(pdf(MAX_FILE_BYTES))).toBeNull();
    expect(validateFile(pdf(MAX_FILE_BYTES + 1))).toContain('10 MB');
  });

  it('odrzuca pusty plik', () => {
    expect(validateFile(pdf(0))).toContain('pusty');
  });
});

describe('hasPdfSignature', () => {
  it('rozpoznaje nagłówek %PDF-', async () => {
    expect(await hasPdfSignature(new Blob(['%PDF-1.7\n...']))).toBe(true);
    expect(await hasPdfSignature(new Blob(['\n\n%PDF-1.4']))).toBe(true);
  });

  it('odrzuca plik z rozszerzeniem .pdf, który nie jest PDF', async () => {
    expect(await hasPdfSignature(new Blob(['<html>to nie pdf</html>']))).toBe(false);
  });
});

describe('analyze (klient API)', () => {
  const request = { fileName: 'a.pdf', pages: 1, text: 'tekst' };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_API_URL', 'https://api.test');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  async function analyze() {
    const module = await import('../src/api/analyze');
    return module.analyze(request);
  }

  it('zwraca wynik dopiero po walidacji', async () => {
    const result = { ...sample, document: { ...sample.document, fileName: 'a.pdf', pages: 1 } };
    mockFetch(json(result));
    await expect(analyze()).resolves.toEqual(result);
  });

  it('nie pokazuje danych w złym formacie', async () => {
    mockFetch(json({ ...sample, summary: 42 }));
    await expect(analyze()).rejects.toThrow('nieoczekiwanym formacie');
  });

  it('przekazuje komunikat serwera i obsługuje brak sieci', async () => {
    mockFetch(json({ error: 'Dokument jest za duży.' }, 413));
    await expect(analyze()).rejects.toThrow('Dokument jest za duży.');
    mockFetch(new TypeError('offline'));
    await expect(analyze()).rejects.toThrow('Brak połączenia');
  });

  it('po przekroczeniu czasu podaje osobny komunikat', async () => {
    mockFetch(new DOMException('timeout', 'TimeoutError'));
    await expect(analyze()).rejects.toThrow('nie odpowiedział na czas');
  });
});
