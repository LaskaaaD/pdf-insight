import { analysisSchema, type Analysis, type AnalyzeRequest } from '../../shared/schema';

const API_URL: string = import.meta.env.VITE_API_URL ?? '';

/** Dłużej niż limit całej analizy po stronie serwera, żeby dostać jego komunikat. */
export const CLIENT_TIMEOUT_MS = 120_000;

export async function analyze(request: AnalyzeRequest): Promise<Analysis> {
  if (!API_URL) throw new Error('Brak adresu API (zmienna VITE_API_URL).');
  let response: Response;
  try {
    response = await fetch(`${API_URL.replace(/\/$/, '')}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('Serwer nie odpowiedział na czas. Spróbuj ponownie.');
    }
    throw new Error('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.');
  }

  const body: unknown = await response.json().catch(() => null);
  if (response.status === 429)
    throw new Error('Za dużo zapytań. Poczekaj minutę i spróbuj ponownie.');
  if (!response.ok) {
    const message =
      typeof body === 'object' && body !== null && 'error' in body ? String(body.error) : '';
    throw new Error(message || `Serwer zwrócił błąd ${response.status}.`);
  }
  const parsed = analysisSchema.safeParse(body);
  if (!parsed.success) throw new Error('Serwer zwrócił dane w nieoczekiwanym formacie.');
  return parsed.data;
}
