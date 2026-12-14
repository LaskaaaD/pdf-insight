import type { ModelOutput } from '../../shared/schema';

/**
 * Sprawdzenie faktów w kodzie: kwota lub data, której nie ma w tekście dokumentu, jest
 * usuwana. Wyjątek: fakt przypisany przez model do strony, która była skanem (jej treść
 * zna tylko model). Zod sprawdza kształt danych, a to sprawdza, czy liczby nie są zmyślone.
 */

const MULTIPLIERS: Record<string, number> = {
  tys: 1e3,
  thousand: 1e3,
  k: 1e3,
  mln: 1e6,
  million: 1e6,
  mio: 1e6,
  m: 1e6,
  mld: 1e9,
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
  const token = /\d+(?:[.,]\d+)*(?:\s\d{3}(?:[.,]\d+)?)*(?:\s*(\p{L}+))?/gu;
  for (const match of text.matchAll(token)) {
    const unit = match[1]?.toLowerCase() ?? '';
    const numeric = unit ? match[0].slice(0, match[0].length - unit.length).trim() : match[0];
    const parts = numeric.split(/\s/);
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
  [/^(stycz|jan|janv|jän)/, 1],
  [/^(lut|feb|fév|fev)/, 2],
  [/^(mar|mär)/, 3],
  [/^(kwie|apr|avr)/, 4],
  [/^(maj|may|mai)/, 5],
  [/^(czerw|jun|juin)/, 6],
  [/^(lip|jul|juil)/, 7],
  [/^(sierp|aug|aoû|aou)/, 8],
  [/^(wrze|sep)/, 9],
  [/^(paźdz|pazdz|oct|okt)/, 10],
  [/^(listop|nov)/, 11],
  [/^(grud|dec|déc|dez)/, 12],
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
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g))
    found.add(`${m[1]}-${m[2]}-${m[3]}`);
  for (const m of text.matchAll(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g)) {
    found.add(iso(Number(m[3]), Number(m[2]), Number(m[1])));
  }
  // "12 marca 2026", "1st May 2031", "4. März 2026"
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th|\.)?\s+(\p{L}+)\.?,?\s+(\d{4})/gu)) {
    const month = monthNumber(m[2] ?? '');
    if (month) found.add(iso(Number(m[3]), month, Number(m[1])));
  }
  // "May 1, 2031"
  for (const m of text.matchAll(/\b(\p{L}+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/gu)) {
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
  return {
    ...output,
    amounts: output.amounts.filter((a) => numbers.has(key(a.value)) || fromScan(a.page)),
    // Gdy w tekście nie rozpoznano żadnej daty (np. nieznany zapis miesięcy), nie filtrujemy.
    dates:
      dates.size === 0
        ? output.dates
        : output.dates.filter((d) => dates.has(d.date) || fromScan(d.page)),
  };
}
