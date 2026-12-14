import { z } from 'zod';
import { analysisSchema, type Analysis } from '../../shared/schema';

const KEY = 'pdf-insight:history';
const LIMIT = 10;

const entrySchema = z.object({ id: z.string(), savedAt: z.string(), analysis: analysisSchema });
export type HistoryEntry = z.infer<typeof entrySchema>;

export function loadHistory(): HistoryEntry[] {
  try {
    const parsed = z.array(entrySchema).safeParse(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function save(entries: HistoryEntry[]): HistoryEntry[] {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // Brak miejsca lub zablokowany storage: historia działa tylko do zamknięcia karty.
  }
  return entries;
}

export function addToHistory(entries: HistoryEntry[], analysis: Analysis): HistoryEntry[] {
  const entry = { id: crypto.randomUUID(), savedAt: new Date().toISOString(), analysis };
  return save([entry, ...entries].slice(0, LIMIT));
}

export function clearHistory(): HistoryEntry[] {
  return save([]);
}
