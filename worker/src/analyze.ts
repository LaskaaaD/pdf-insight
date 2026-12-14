import {
  analysisSchema,
  type Analysis,
  type ModelOutput,
  type ParsedRequest,
} from '../../shared/schema';
import { splitIntoChunks } from './chunk';
import { extract, type LlmConfig } from './llm';
import { mergeResults } from './merge';

const OVERVIEW_HINT = `To są notatki z kolejnych części JEDNEGO dokumentu. Opisz cały dokument.
Nie pisz o "fragmentach" ani notatkach. Gdy późniejsza część zawiera zmianę, podaj stan po zmianie.`;

export async function analyzeDocument(
  config: LlmConfig,
  request: ParsedRequest,
): Promise<Analysis> {
  const chunks = request.text ? splitIntoChunks(request.text) : ['(tylko skany)'];
  const parts: ModelOutput[] = [];
  // Po kolei, a nie równolegle: darmowe plany API mają niski limit zapytań na minutę.
  for (const chunk of chunks) {
    // Skany idą razem z ostatnim fragmentem: aneksy zwykle są na końcu dokumentu.
    const images: string[] = parts.length === chunks.length - 1 ? request.images : [];
    parts.push(await extract(config, chunk, images));
  }

  let [result] = parts;
  if (parts.length > 1) {
    const notes = parts
      .map((p, i) => `Fragment ${i + 1}: ${JSON.stringify({ ...p, keywords: [] })}`)
      .join('\n');
    result = mergeResults(parts, await extract(config, `${OVERVIEW_HINT}\n${notes}`));
  }
  if (!result) throw new Error('empty document');

  return analysisSchema.parse({
    ...result,
    document: { ...result.document, fileName: request.fileName, pages: request.pages },
  });
}
