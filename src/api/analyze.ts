import { analysisSchema, type Analysis, type AnalyzeRequest } from '../../shared/schema';

const API_URL: string = import.meta.env.VITE_API_URL ?? '';

export async function analyze(request: AnalyzeRequest): Promise<Analysis> {
  if (!API_URL) throw new Error('Brak adresu API (zmienna VITE_API_URL).');
  let response: Response;
  try {
    response = await fetch(`${API_URL.replace(/\/$/, '')}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
  } catch {
    throw new Error('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.');
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof body === 'object' && body !== null && 'error' in body ? String(body.error) : '';
    throw new Error(message || `Serwer zwrócił błąd ${response.status}.`);
  }
  const parsed = analysisSchema.safeParse(body);
  if (!parsed.success) throw new Error('Serwer zwrócił dane w nieoczekiwanym formacie.');
  return parsed.data;
}
