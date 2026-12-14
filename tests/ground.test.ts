import { describe, expect, it } from 'vitest';
import { datesIn, groundFacts, numbersIn } from '../worker/src/ground';
import { sample } from './sample';

describe('numbersIn', () => {
  const numbers = numbersIn(
    'Cena 12 300,00 zł, VAT 2 829,00 PLN. Fee: 4,200.00 GBP i 1,150 EUR. Stawka 1,15 zł/km. ' +
      'Kapitał 2 500 000,00 zł, wzrost o 4,2 mln zł. Opłata 40 EUR. Kwota\n295 200,00 zł.',
  );

  it.each([12300, 2829, 4200, 1150, 1.15, 2500000, 4200000, 40, 295200])('zawiera %s', (n) => {
    expect(numbers.has(n.toFixed(2))).toBe(true);
  });

  it.each([400, 4350000, 1, 12301])('nie zawiera %s', (n) => {
    expect(numbers.has(n.toFixed(2))).toBe(false);
  });
});

describe('datesIn', () => {
  const dates = datesIn(
    'Zawarta 12.03.2031 r. Start 1 kwietnia 2031 r., dane od 1 stycznia 2019 r. ' +
      'Due 2031-07-18, issued May 4, 2031 and 5th June 2031. Raport za wrzesień 2030.',
  );

  it('rozpoznaje zapisy liczbowe, polskie i angielskie', () => {
    for (const date of [
      '2031-03-12',
      '2031-04-01',
      '2019-01-01',
      '2031-07-18',
      '2031-05-04',
      '2031-06-05',
    ]) {
      expect(dates.has(date)).toBe(true);
    }
  });

  it('nie zmyśla dnia dla samego miesiąca ani innego roku', () => {
    expect(dates.has('2030-09-01')).toBe(false);
    expect(dates.has('2031-01-01')).toBe(false);
  });
});

describe('groundFacts', () => {
  const text =
    '[strona 1]\nOpłata 40 EUR płatna 15.05.2031.\n\n[strona 2: skan w załączonym obrazie 1]';
  const output = {
    ...sample,
    amounts: [
      { value: 40, currency: 'EUR', context: 'opłata', page: 1 },
      { value: 400, currency: 'EUR', context: 'zmyślona', page: 1 },
      { value: 900, currency: 'EUR', context: 'ze skanu', page: 2 },
      { value: 950, currency: 'EUR', context: 'bez strony' },
    ],
    dates: [
      { date: '2031-05-15', context: 'płatność', page: 1 },
      { date: '2031-01-01', context: 'zmyślona', page: 1 },
      { date: '2031-06-01', context: 'ze skanu', page: 2 },
    ],
  };

  it('zostawia fakty z tekstu i ze skanu, usuwa zmyślone', () => {
    const result = groundFacts(output, text);
    expect(result.amounts.map((a) => a.value)).toEqual([40, 900]);
    expect(result.dates.map((d) => d.date)).toEqual(['2031-05-15', '2031-06-01']);
  });

  it('nie filtruje dat, gdy w tekście nie rozpoznano żadnej', () => {
    const result = groundFacts(output, 'Tekst bez dat, kwota 40 EUR.');
    expect(result.dates).toHaveLength(3);
  });
});
