import type { ModelOutput } from '../shared/schema';

/** Dane przykładowe do testów. */
export const sample: ModelOutput = {
  document: { language: 'pl', type: 'umowa', title: 'Umowa serwisowa', date: '2026-09-01' },
  summary: 'Zdanie pierwsze. Zdanie drugie. Zdanie trzecie.',
  keyPoints: ['a', 'b', 'c'],
  entities: { organizations: ['Przykład sp. z o.o.'], people: [] },
  amounts: [{ value: 12500, currency: 'PLN', context: 'wynagrodzenie' }],
  dates: [{ date: '2026-10-01', context: 'termin płatności' }],
  keywords: ['serwis'],
};
