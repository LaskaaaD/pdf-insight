import { MAX_FILE_BYTES } from '../../shared/schema';

/** Zwraca komunikat błędu albo null, gdy plik można analizować. */
export function validateFile(file: Pick<File, 'name' | 'type' | 'size'>): string | null {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return 'Obsługiwane są tylko pliki PDF.';
  if (file.size === 0) return 'Plik jest pusty.';
  if (file.size > MAX_FILE_BYTES) return 'Plik jest większy niż 10 MB.';
  return null;
}
