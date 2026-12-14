import { getDocument, GlobalWorkerOptions, type PDFPageProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { MAX_IMAGE_CHARS, MAX_SCANNED_PAGES, MAX_TEXT_CHARS } from '../../shared/schema';

GlobalWorkerOptions.workerSrc = workerUrl;

export class PdfError extends Error {}

/** Strona z mniejszą liczbą znaków jest traktowana jak skan. */
const MIN_PAGE_CHARS = 20;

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
      if (line.trim().length >= MIN_PAGE_CHARS) {
        pageTexts.push(`[strona ${number}]\n${line.trim()}`);
        continue;
      }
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
