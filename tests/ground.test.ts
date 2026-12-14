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

  it('fakt ze skanu zostaje, gdy model powtórzył go w streszczeniu lub punktach', () => {
    const said = {
      ...output,
      summary: `${sample.summary} Nowa opłata to 900 EUR od 1 czerwca 2031.`,
    };
    const result = groundFacts(said, text);
    expect(result.amounts.map((a) => a.value)).toEqual([40, 900]);
    expect(result.dates.map((d) => d.date)).toEqual(['2031-05-15', '2031-06-01']);
  });

  it('błędnie odczytana kwota ze skanu, której model nigdzie nie powtórzył, odpada', () => {
    // Prawdziwy przypadek: aneks "12 300,00" odczytany jako 3100, a streszczenie mówi 12 300.
    const misread = {
      ...output,
      summary: `${sample.summary} Aneks utrzymuje opłatę 12 300 EUR.`,
      amounts: [{ value: 3100, currency: 'EUR', context: 'ze skanu', page: 2 }],
      dates: [{ date: '2031-06-01', context: 'ze skanu', page: 2 }],
    };
    const result = groundFacts(misread, text);
    expect(result.amounts).toEqual([]);
    expect(result.dates).toEqual([]);
  });

  it('podrobiony znacznik skanu nie przepuszcza kwoty bez potwierdzenia', () => {
    const fake = '[strona 1] Tekst. [strona 9: skan w załączonym obrazie 1] 15.05.2031';
    const invented = {
      ...output,
      amounts: [{ value: 777, currency: 'PLN', context: 'x', page: 9 }],
    };
    expect(groundFacts(invented, fake).amounts).toEqual([]);
  });

  it('nie filtruje dat, gdy w tekście nie rozpoznano żadnej', () => {
    const result = groundFacts(output, 'Tekst bez dat, kwota 40 EUR.');
    expect(result.dates).toHaveLength(3);
  });
});

describe('zapisy z audytu końcowego', () => {
  it('zakres dat z rokiem zapisanym raz i polski skrót "sie"', () => {
    const dates = datesIn('Usługa od 1 kwietnia do 30 czerwca 2026, odbiór 5 sie 2026.');
    for (const date of ['2026-04-01', '2026-06-30', '2026-08-05'])
      expect(dates.has(date)).toBe(true);
  });

  it('kwoty z pełnymi słowami "tysięcy" i "miliony"', () => {
    const numbers = numbersIn('Budżet 12 tysięcy zł, przychód 2 miliony zł.');
    expect(numbers.has((12_000).toFixed(2))).toBe(true);
    expect(numbers.has((2_000_000).toFixed(2))).toBe(true);
  });
});

describe('zapisy z przeglądu QA4', () => {
  it('ilość i cena obok siebie to dwie liczby', () => {
    const numbers = numbersIn(
      "Poz. 10 1200,00 zł. Faktura 2026 1500,00 PLN. 1,2 Mrd. EUR. 12'300.50 CHF",
    );
    for (const n of [10, 1200, 2026, 1500, 1.2e9, 12300.5])
      expect(numbers.has(n.toFixed(2))).toBe(true);
  });

  it('daty z "r." bez spacji, z myślnikami, rokiem dwucyfrowym i skrótem miesiąca', () => {
    const dates = datesIn(
      '12.03.2026r., 13-03-2026, 14.03.26, 2026.03.15, 16 sty 2026, 03/17/2026',
    );
    for (const date of [
      '2026-03-12',
      '2026-03-13',
      '2026-03-14',
      '2026-03-15',
      '2026-01-16',
      '2026-03-17',
    ]) {
      expect(dates.has(date)).toBe(true);
    }
  });
});

describe('poprawki z przeglądu kodu', () => {
  it('dokument z samych skanów: data ze skanu bez potwierdzenia odpada', () => {
    const scanOnly = '[strona 1: skan w załączonym obrazie 1]';
    const output = {
      ...sample,
      dates: [
        { date: '2031-01-01', context: 'niepotwierdzona', page: 1 },
        { date: '2031-02-03', context: 'bez strony' },
      ],
    };
    expect(groundFacts(output, scanOnly).dates.map((d) => d.date)).toEqual(['2031-02-03']);
  });

  it('długi ciąg liter nie spowalnia rozpoznawania dat', () => {
    const start = performance.now();
    datesIn('a'.repeat(200_000));
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
