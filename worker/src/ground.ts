import type { ModelOutput } from '../../shared/schema';

/**
 * Sprawdzenie faktów w kodzie: kwota lub data, której nie ma w tekście dokumentu, jest
 * usuwana. Strona będąca skanem nie ma tekstu, więc fakt przypisany do niej zostaje tylko wtedy,
 * gdy model powtórzył tę samą wartość w streszczeniu lub kluczowych punktach (błędnie odczytana
 * liczba zwykle się nie zgadza). Zod sprawdza kształt danych, a to sprawdza, czy liczby nie są
 * zmyślone.
 */

const MULTIPLIERS: Record<string, number> = {
  tys: 1e3,
  tysiąc: 1e3,
  tysiące: 1e3,
  tysięcy: 1e3,
  milion: 1e6,
  miliona: 1e6,
  miliony: 1e6,
  milionów: 1e6,
  miliard: 1e9,
  miliarda: 1e9,
  miliardy: 1e9,
  miliardów: 1e9,
  thousand: 1e3,
  k: 1e3,
  mln: 1e6,
  million: 1e6,
  mio: 1e6,
  m: 1e6,
  mld: 1e9,
  mrd: 1e9,
  billion: 1e9,
  bn: 1e9,
};

const key = (value: number) => value.toFixed(2);

/** Możliwe odczytania zapisu liczby: "12 300,00", "4,200.00", "1.15", "4,2". */
function readings(raw: string): number[] {
  const values: number[] = [];
  const add = (text: string) => {
    const value = Number(text);
    if (Number.isFinite(value)) values.push(value);
  };
  const lastComma = raw.lastIndexOf(',');
  const lastDot = raw.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? ',' : '.';
    const thousands = decimal === ',' ? '.' : ',';
    add(raw.split(thousands).join('').replace(decimal, '.'));
  } else {
    const separator = lastComma >= 0 ? ',' : lastDot >= 0 ? '.' : '';
    if (!separator) add(raw);
    else {
      const groups = raw.split(separator);
      // Kropka lub przecinek może być separatorem tysięcy albo części dziesiętnej.
      if (groups.slice(1).every((g) => g.length === 3)) add(groups.join(''));
      if (groups.length === 2) add(groups.join('.'));
    }
  }
  return values;
}

/** Wszystkie wartości liczbowe zapisane w tekście (z mnożnikami typu "4,2 mln"). */
export function numbersIn(text: string): Set<string> {
  const found = new Set<string>();
  // Grupa tysięcy to dokładnie 3 cyfry: "10 1200,00" to dwie liczby, a nie "10 120" i "0,00".
  // Apostrof to separator tysięcy w zapisie szwajcarskim (12'300.50).
  const token = /\d+(?:[.,']\d+)*(?:\s\d{3}(?!\d)(?:[.,]\d+)?)*(?:\s*(\p{L}+))?/gu;
  for (const match of text.matchAll(token)) {
    const unit = match[1]?.toLowerCase() ?? '';
    const numeric = unit ? match[0].slice(0, match[0].length - unit.length).trim() : match[0];
    const parts = numeric.replaceAll("'", '').split(/\s/);
    // Każdy spójny ciąg grup "12 300" oraz pojedyncze grupy (np. sąsiednie komórki tabeli).
    for (let start = 0; start < parts.length; start += 1) {
      for (let end = start; end < parts.length; end += 1) {
        for (const value of readings(parts.slice(start, end + 1).join(''))) {
          found.add(key(value));
          const multiplier = end === parts.length - 1 ? MULTIPLIERS[unit] : undefined;
          if (multiplier) found.add(key(value * multiplier));
        }
      }
    }
  }
  return found;
}

const MONTHS: [RegExp, number][] = [
  [/^(sty|jan|jän)/, 1],
  [/^(lut|feb|fév|fev)/, 2],
  [/^(mar|mär)/, 3],
  [/^(kwi|apr|avr)/, 4],
  [/^(maj|may|mai)/, 5],
  [/^(cze|jun|juin)/, 6],
  [/^(lip|jul|juil)/, 7],
  [/^(sie$|sier|aug|aoû|aou)/, 8],
  [/^(wrz|sep)/, 9],
  [/^(paź|paz|oct|okt)/, 10],
  [/^(lis|nov)/, 11],
  [/^(gru|dec|déc|dez)/, 12],
];

function monthNumber(word: string): number | undefined {
  const lower = word.toLowerCase();
  return MONTHS.find(([pattern]) => pattern.test(lower))?.[1];
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Wszystkie pełne daty (dzień, miesiąc, rok) zapisane w tekście. */
export function datesIn(text: string): Set<string> {
  const found = new Set<string>();
  const year = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));
  // 2026-03-12, 2026.03.12, 2026/03/12
  for (const m of text.matchAll(/(?<!\d)(\d{4})([-./])(\d{1,2})\2(\d{1,2})(?!\d)/g)) {
    found.add(iso(Number(m[1]), Number(m[3]), Number(m[4])));
  }
  // 12.03.2026, 12.03.2026r., 12-03-26; przy "/" także zapis amerykański 03/12/2026.
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})([-./])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/g)) {
    const [first, second, y] = [Number(m[1]), Number(m[3]), year(m[4] ?? '')];
    found.add(iso(y, second, first));
    if (m[2] === '/') found.add(iso(y, first, second));
  }
  // "12 marca 2026", "12 mar. 2026", "1st May 2031", "4. März 2026"
  const dayMonthYear = /(?<!\d)(\d{1,2})(?:st|nd|rd|th|\.)?\s+(\p{L}+)\.?,?\s+(\d{4})(?!\d)/gu;
  for (const m of text.matchAll(dayMonthYear)) {
    const month = monthNumber(m[2] ?? '');
    if (month) found.add(iso(Number(m[3]), month, Number(m[1])));
  }
  // Zakres "od 1 kwietnia do 30 czerwca 2026": rok jest zapisany tylko raz, po drugiej dacie.
  // Dzień z nazwą miesiąca bez roku dostaje najbliższy rok zapisany w ciągu 40 znaków dalej.
  const dayMonth = /(?<!\d)(\d{1,2})\.?\s+(\p{L}+)(?=[\s\S]{0,40}?(?<!\d)((?:19|20)\d{2})(?!\d))/gu;
  for (const m of text.matchAll(dayMonth)) {
    const month = monthNumber(m[2] ?? '');
    if (month) found.add(iso(Number(m[3]), month, Number(m[1])));
  }
  // "May 1, 2031". Słowo zaczyna się na granicy, inaczej długi ciąg liter kosztuje O(n²).
  for (const m of text.matchAll(
    /(?<!\p{L})(\p{L}+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/gu,
  )) {
    const month = monthNumber(m[1] ?? '');
    if (month) found.add(iso(Number(m[3]), month, Number(m[2])));
  }
  return found;
}

/** Numery stron, które poszły do modelu jako obrazy (znacznik z przeglądarki). */
export function scannedPages(text: string): Set<number> {
  return new Set([...text.matchAll(/\[strona (\d+): skan/g)].map((m) => Number(m[1])));
}

export function groundFacts(output: ModelOutput, text: string): ModelOutput {
  const numbers = numbersIn(text);
  const dates = datesIn(text);
  const scans = scannedPages(text);
  const fromScan = (page: number | null | undefined) => page != null && scans.has(page);
  // Co model sam napisał w streszczeniu i punktach: potwierdzenie faktów ze skanów.
  const stated = [output.summary, ...output.keyPoints].join('\n');
  const statedNumbers = numbersIn(stated);
  const statedDates = datesIn(stated);
  return {
    ...output,
    amounts: output.amounts.filter((a) => {
      const value = key(a.value);
      return numbers.has(value) || (fromScan(a.page) && statedNumbers.has(value));
    }),
    dates: output.dates.filter((d) => {
      if (fromScan(d.page)) return dates.has(d.date) || statedDates.has(d.date);
      // Gdy w tekście nie rozpoznano żadnej daty (np. nieznany zapis miesięcy), nie filtrujemy.
      return dates.size === 0 || dates.has(d.date);
    }),
  };
}
