// Skróty, po których kropka zwykle nie kończy zdania (porównanie bez wielkości liter).
const ABBREVIATIONS = new Set(
  (
    'ul al pl nr np tj tzn tzw ok por zob wg ww jw sp o.o s.a sp.k sp.j dr inż mgr prof hab św ' +
    'm.in ust art pkt poz zał tys mln mld godz min max e.g i.e mr mrs ms inc ltd corp vs etc no approx'
  ).split(' '),
);

/**
 * Liczy zdania w tekście. Kropka kończy zdanie tylko wtedy, gdy po niej jest odstęp
 * i wielka litera, cyfra albo cudzysłów (lub koniec tekstu) i nie stoi po skrócie
 * ani po inicjale. Dzięki temu "12.03.2026", "12 300,00 zł", "ul. Portowa" czy
 * "A. Kowalczyk" nie dzielą zdania.
 */
export function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  let count = 0;
  const end = /([.!?…]+)(?=["”')]*(?:\s+["„“'(\p{Lu}\d]|\s*$))/gu;
  for (const match of trimmed.matchAll(end)) {
    const atEnd = /^["”')]*\s*$/u.test(trimmed.slice(match.index + match[0].length));
    if (!atEnd && match[1] === '.') {
      const before = trimmed.slice(0, match.index);
      const word = /(\S+)$/u.exec(before)?.[1]?.replace(/^[("„“']+/u, '') ?? '';
      // Skrót albo inicjał ("A. Kowalczyk"); małe "r." (rok) zwykle kończy zdanie.
      if (ABBREVIATIONS.has(word.toLowerCase()) || /^\p{Lu}$/u.test(word)) continue;
    }
    count += 1;
  }
  // Tekst bez końcowej kropki to też zdanie.
  return /[.!?…]["”')]*\s*$/u.test(trimmed) ? count : count + 1;
}

/**
 * Prosty licznik: każdy znak końca zdania przed odstępem lub końcem tekstu. Liczy też kropki
 * po skrótach, więc zwykle zawyża wynik, a countSentences raczej zaniża.
 */
export function countPunctuation(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const marks = [...trimmed.matchAll(/[.!?…]+(?=["”')]*(?:\s|$))/gu)].length;
  return /[.!?…]["”')]*\s*$/u.test(trimmed) ? marks : marks + 1;
}

/**
 * Czy tekst ma od min do max zdań. Liczenie zdań jest heurystyką, więc wystarczy, że jedna
 * z dwóch metod mieści się w zakresie: poprawne streszczenie z "sp. z o.o." na końcu zdania
 * nie zostanie odrzucone, a 1 albo 8 zdań nadal tak.
 */
export function hasSentenceCount(text: string, min: number, max: number): boolean {
  return [countSentences(text), countPunctuation(text)].some((n) => n >= min && n <= max);
}
