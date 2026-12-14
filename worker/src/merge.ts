import { LIMITS, type ModelOutput } from '../../shared/schema';

function unique<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Map<string, T>();
  for (const item of items) {
    const id = key(item).toLowerCase();
    if (!seen.has(id)) seen.set(id, item);
  }
  return [...seen.values()];
}

/**
 * Listy faktów łączymy w kodzie, żeby model nie mógł nic zgubić ani dodać.
 * Streszczenie, punkty i opis dokumentu bierzemy z końcowego wywołania modelu.
 */
export function mergeResults(parts: ModelOutput[], overview: ModelOutput): ModelOutput {
  return {
    ...overview,
    entities: {
      organizations: unique(
        parts.flatMap((p) => p.entities.organizations),
        (name) => name,
      ).slice(0, LIMITS.names),
      people: unique(
        parts.flatMap((p) => p.entities.people),
        (name) => name,
      ).slice(0, LIMITS.names),
    },
    amounts: unique(
      parts.flatMap((p) => p.amounts),
      // Ta sama kwota może znaczyć dwie różne rzeczy (kaucja i kara), więc liczy się też opis.
      (a) => `${a.value}|${a.currency}|${a.context}`,
    ).slice(0, LIMITS.amounts),
    dates: unique(
      parts.flatMap((p) => p.dates),
      (d) => `${d.date}|${d.context}`,
    ).slice(0, LIMITS.dates),
    keywords: unique(
      parts.flatMap((p) => p.keywords),
      (word) => word,
    ).slice(0, LIMITS.keywords),
  };
}
