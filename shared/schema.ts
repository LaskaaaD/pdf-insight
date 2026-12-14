import { z } from 'zod';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TEXT_CHARS = 200_000;
export const MAX_SCANNED_PAGES = 5;
export const MAX_IMAGE_CHARS = 1_500_000;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'data musi mieć format YYYY-MM-DD')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
  }, 'taka data nie istnieje');

const text = z.string().trim().min(1);

/** To, co zwraca model. Nazwy pliku i liczby stron model nie zgaduje. */
export const modelOutputSchema = z.object({
  document: z.object({
    language: z.string().regex(/^[a-z]{2}$/, 'kod ISO 639-1'),
    type: z.enum(['faktura', 'umowa', 'oferta', 'raport', 'inne']),
    title: text.nullable(),
    date: isoDate.nullable(),
  }),
  summary: text,
  keyPoints: z.array(text).min(3).max(7),
  entities: z.object({ organizations: z.array(text), people: z.array(text) }),
  amounts: z.array(
    z.object({
      value: z.number().finite(),
      currency: z.string().regex(/^[A-Z]{3}$/, 'kod ISO 4217'),
      context: text,
    }),
  ),
  dates: z.array(z.object({ date: isoDate, context: text })),
  keywords: z.array(text),
});

export const analysisSchema = modelOutputSchema.extend({
  document: modelOutputSchema.shape.document.extend({
    fileName: z.string().min(1),
    pages: z.number().int().positive(),
  }),
});

const jpegDataUrl = z
  .string()
  .max(MAX_IMAGE_CHARS)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/);

export const analyzeRequestSchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    pages: z.number().int().positive().max(5000),
    text: z.string().trim().max(MAX_TEXT_CHARS),
    /** Strony bez warstwy tekstowej (skany), jako obrazy dla modelu. */
    images: z.array(jpegDataUrl).max(MAX_SCANNED_PAGES).default([]),
  })
  .refine((r) => r.text.length > 0 || r.images.length > 0, 'dokument jest pusty');

export type ModelOutput = z.infer<typeof modelOutputSchema>;
export type Analysis = z.infer<typeof analysisSchema>;
export type AnalyzeRequest = z.input<typeof analyzeRequestSchema>;
export type ParsedRequest = z.output<typeof analyzeRequestSchema>;
