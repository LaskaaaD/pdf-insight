import { describe, expect, it } from 'vitest';
import { modelOutputSchema } from '../shared/schema';
import { countSentences } from '../shared/sentences';
import { sample } from './sample';

describe('countSentences', () => {
  it.each([
    ['Jedno zdanie.', 1],
    ['Bez kropki na końcu', 1],
    ['Pierwsze. Drugie! Trzecie?', 3],
    ['Umowę zawarto 12.03.2026 r. w Gdańsku. Wynagrodzenie wynosi 12 300,00 zł netto.', 2],
    ['Siedziba: ul. Portowa 18. Reprezentuje ją A. Kowalczyk, m.in. jako prezes.', 2],
    ['Strony to Firma sp. z o.o. i Spółka S.A. z Wrocławia. Umowa trwa 24 mies.', 2],
    ['Umowę zawarto w 2026 r. Strony ustaliły cenę.', 2],
    ['The fee is 1,200.50 USD. It is due on 1 May. Payment e.g. by transfer.', 3],
    ['Cytat kończy zdanie „tak”. Następne zdanie.', 2],
    ['', 0],
  ])('%s → %i', (text, expected) => {
    expect(countSentences(text)).toBe(expected);
  });
});

describe('summary w schemacie', () => {
  const withSummary = (summary: string) => modelOutputSchema.safeParse({ ...sample, summary });

  it('przyjmuje od 3 do 5 zdań', () => {
    expect(withSummary('A jest. B jest. C jest.').success).toBe(true);
    expect(withSummary('A jest. B jest. C jest. D jest. E jest.').success).toBe(true);
  });

  it('odrzuca mniej niż 3 i więcej niż 5 zdań', () => {
    expect(withSummary('A jest. B jest.').success).toBe(false);
    expect(withSummary('A. B jest. C jest. D jest. E jest. F jest. G jest.').success).toBe(false);
  });
});

describe('streszczenia, których licznik nie może odrzucić (regresja z przeglądu)', () => {
  it.each([
    'Umowa zawarta z ABC sp. z o.o. Dotyczy dostaw. Wartość to 10 000 zł.',
    'Agreement between Acme Inc. Payment is due in 30 days. Term is 12 months.',
    'Zamawiający: XYZ S.A. Umowa obowiązuje do 2027. Kara wynosi 5%.',
    'Pierwsze zdanie. drugie małą literą. Trzecie zdanie.',
  ])('%s', (summary) => {
    expect(modelOutputSchema.safeParse({ ...sample, summary }).success).toBe(true);
  });
});
