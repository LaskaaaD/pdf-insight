import { vi } from 'vitest';

/** Odpowiedź API zgodnego z OpenAI z podaną treścią wiadomości. */
export function completion(content: string, status = 200): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });
}

/** Podmienia globalny fetch na kolejne odpowiedzi; zwraca mock do sprawdzania wywołań. */
export function mockFetch(...steps: (Response | Error)[]) {
  const mock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => {
    const step = steps.shift();
    if (!step) throw new Error('unexpected fetch');
    if (step instanceof Error) throw step;
    return step;
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
