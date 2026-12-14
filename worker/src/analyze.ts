import {
  analysisSchema,
  type Analysis,
  type ModelOutput,
  type ParsedRequest,
} from '../../shared/schema';
import { splitIntoChunks } from './chunk';
import { groundFacts } from './ground';
import { extract, type LlmConfig } from './llm';
import { mergeResults } from './merge';

/** Cała analiza (wszystkie fragmenty i ponowienia) musi się zmieścić w tym czasie. */
export const ANALYSIS_TIMEOUT_MS = 100_000;

const OVERVIEW_HINT = `To są notatki z kolejnych części JEDNEGO dokumentu. Opisz cały dokument.
Nie pisz o "fragmentach" ani notatkach. Gdy późniejsza część zawiera zmianę, podaj stan po zmianie.`;

const SCAN_MARKER = /skan w załączonym obrazie (\d+)/g;

/**
 * Obrazy skanów idą z fragmentem, w którym jest ich znacznik "[strona N: skan ...]".
 * Obrazy bez znacznika (np. zapytanie spoza aplikacji) idą z ostatnim fragmentem.
 */
export function assignImages(chunks: string[], images: string[]): string[][] {
  const used = new Set<number>();
  const perChunk = chunks.map((chunk) => {
    const own: string[] = [];
    for (const match of chunk.matchAll(SCAN_MARKER)) {
      const index = Number(match[1]) - 1;
      const image = images[index];
      if (image && !used.has(index)) {
        used.add(index);
        own.push(image);
      }
    }
    return own;
  });
  const rest = images.filter((_, index) => !used.has(index));
  perChunk[perChunk.length - 1]?.push(...rest);
  return perChunk;
}

export async function analyzeDocument(
  config: LlmConfig,
  request: ParsedRequest,
  deadline: AbortSignal = AbortSignal.timeout(ANALYSIS_TIMEOUT_MS),
): Promise<Analysis> {
  const chunks = request.text ? splitIntoChunks(request.text) : ['(tylko skany)'];
  const images = assignImages(chunks, request.images);
  // Fragmenty równolegle: po kolei 5 fragmentów nie mieściło się w limicie 100 s
  // (3 fragmenty trwały 73 s). Limit zapytań płatnego API to wytrzymuje.
  const parts: ModelOutput[] = await Promise.all(
    chunks.map(async (chunk, index) => {
      const part = await extract(config, chunk, deadline, images[index]);
      // Kwoty i daty, których nie ma w tekście tego fragmentu (ani na skanie), odpadają.
      return groundFacts(part, chunk);
    }),
  );

  let [result] = parts;
  if (parts.length > 1) {
    const notes = parts
      .map((p, i) => `Fragment ${i + 1}: ${JSON.stringify({ ...p, keywords: [] })}`)
      .join('\n');
    result = mergeResults(parts, await extract(config, notes, deadline, [], OVERVIEW_HINT));
  }
  if (!result) throw new Error('empty document');

  return analysisSchema.parse({
    ...result,
    document: { ...result.document, fileName: request.fileName, pages: request.pages },
  });
}
