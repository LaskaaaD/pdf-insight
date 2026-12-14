// Wersja "legacy" działa też w starszych przeglądarkach.
import {
  getDocument,
  GlobalWorkerOptions,
  OPS,
  type PDFPageProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { MAX_IMAGE_CHARS, MAX_SCANNED_PAGES, MAX_TEXT_CHARS } from '../../shared/schema';

GlobalWorkerOptions.workerSrc = workerUrl;

export class PdfError extends Error {}

/** Poniżej tylu znaków strona z obrazem jest traktowana jak skan (może mieć np. pieczątkę). */
const SCAN_TEXT_CHARS = 200;

const IMAGE_OPS: number[] = [
  OPS.paintImageXObject,
  OPS.paintInlineImageXObject,
  OPS.paintImageMaskXObject,
];
// Tekst zamieniony na krzywe też trzeba obejrzeć jako obraz.
const DRAW_OPS: number[] = [...IMAGE_OPS, OPS.constructPath, OPS.shadingFill];

export interface PdfContent {
  text: string;
  pages: number;
  images: string[];
  /** Numery skanów, które nie zmieściły się w limicie. */
  skippedPages: number[];
}

async function renderPage(page: PDFPageProxy): Promise<string> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 1600 / Math.max(base.width, base.height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas.toDataURL('image/jpeg', 0.75);
}

export async function readPdf(file: File): Promise<PdfContent> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const pageTexts: string[] = [];
    const images: string[] = [];
    const skippedPages: number[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const line = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
        .join('');
      // Tekst PDF udający nasz znacznik strony ("[strona 9: skan ...") zostaje rozbrojony,
      // żeby nie dało się nim oznaczyć zmyślonych faktów jako pochodzących ze skanu.
      const pageText = line.trim().replaceAll('[strona', '(strona');
      if (pageText) pageTexts.push(`[strona ${number}]\n${pageText}`);
      if (pageText.length >= SCAN_TEXT_CHARS) continue;
      const { fnArray } = await page.getOperatorList();
      const needed = pageText ? IMAGE_OPS : DRAW_OPS;
      // Pustych stron i krótkich stron z samym tekstem nie wysyłamy jako obraz.
      if (!fnArray.some((op) => needed.includes(op))) continue;
      const image = images.length < MAX_SCANNED_PAGES ? await renderPage(page) : '';
      if (image && image.length <= MAX_IMAGE_CHARS) {
        images.push(image);
        pageTexts.push(`[strona ${number}: skan w załączonym obrazie ${images.length}]`);
      } else {
        skippedPages.push(number);
      }
    }
    const text = pageTexts.join('\n\n').trim();
    if (!text) throw new PdfError('Nie udało się odczytać żadnej strony tego PDF.');
    if (text.length > MAX_TEXT_CHARS) {
      throw new PdfError('Dokument ma za dużo tekstu (limit to około 60-80 stron).');
    }
    return { text, pages: pdf.numPages, images, skippedPages };
  } catch (error) {
    if (error instanceof PdfError) throw error;
    throw new PdfError('Nie udało się odczytać PDF. Plik może być uszkodzony lub zabezpieczony.');
  } finally {
    await task.destroy();
  }
}
