import { describe, expect, it } from 'vitest';
import { analyzeRequestSchema, modelOutputSchema } from '../shared/schema';
import { validateFile } from '../src/lib/validateFile';
import { splitIntoChunks } from '../worker/src/chunk';
import { parseModelOutput } from '../worker/src/llm';
import { mergeResults } from '../worker/src/merge';
import { sample } from './sample';

describe('schemat odpowiedzi AI', () => {
  it('przyjmuje poprawne dane', () => {
    expect(modelOutputSchema.safeParse(sample).success).toBe(true);
  });

  it.each([
    ['złą datę', { document: { ...sample.document, date: '2026-02-30' } }],
    ['nieznany typ', { document: { ...sample.document, type: 'list' } }],
    ['za mało punktów', { keyPoints: ['jeden'] }],
    ['złą walutę', { amounts: [{ value: 1, currency: 'zł', context: 'opłata' }] }],
    ['kwotę jako tekst', { amounts: [{ value: '1', currency: 'PLN', context: 'opłata' }] }],
  ])('odrzuca %s', (_name, patch) => {
    expect(modelOutputSchema.safeParse({ ...sample, ...patch }).success).toBe(false);
  });

  it('czyta JSON opakowany w blok kodu', () => {
    expect(parseModelOutput('```json\n' + JSON.stringify(sample) + '\n```')).toHaveProperty('data');
    expect(parseModelOutput('to nie jest JSON')).toHaveProperty('error');
  });

  it('pomija "kwoty" bez waluty, a nie odrzuca całej analizy', () => {
    const amounts = [
      { value: 100, currency: 'PLN', context: 'opłata' },
      { value: 23, currency: null, context: 'VAT w procentach' },
      { value: 99.5, currency: '%', context: 'dostępność' },
    ];
    const result = parseModelOutput(JSON.stringify({ ...sample, amounts }));
    expect(result).toHaveProperty('data.amounts', [amounts[0]]);
  });

  it('odrzuca pusty tekst w zapytaniu', () => {
    const request = { fileName: 'a.pdf', pages: 1, text: '   ' };
    expect(analyzeRequestSchema.safeParse(request).success).toBe(false);
  });
});

describe('pliki i długie dokumenty', () => {
  it('przyjmuje tylko PDF do 10 MB', () => {
    expect(validateFile({ name: 'a.pdf', type: 'application/pdf', size: 100 })).toBeNull();
    expect(validateFile({ name: 'a.png', type: 'image/png', size: 100 })).not.toBeNull();
    const big = { name: 'a.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 };
    expect(validateFile(big)).not.toBeNull();
  });

  it('dzieli tekst bez gubienia znaków', () => {
    const text = 'linia tekstu\n'.repeat(100);
    const chunks = splitIntoChunks(text, 200);
    expect(chunks.join('')).toBe(text);
    expect(chunks.every((chunk) => chunk.length <= 200)).toBe(true);
  });

  it('łączy fakty z fragmentów bez duplikatów', () => {
    const merged = mergeResults([sample, sample], sample);
    expect(merged.amounts).toHaveLength(1);
    expect(merged.entities.organizations).toEqual(['Przykład sp. z o.o.']);
  });
});
