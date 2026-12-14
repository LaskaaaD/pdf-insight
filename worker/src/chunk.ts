export const CHUNK_CHARS = 48_000;

/** Dzieli tekst na fragmenty, w miarę możliwości na końcu akapitu lub linii. */
export function splitIntoChunks(text: string, size: number = CHUNK_CHARS): string[] {
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > size) {
    const window = rest.slice(0, size);
    const breakAt = Math.max(window.lastIndexOf('\n\n'), window.lastIndexOf('\n'));
    const cut = breakAt > size / 2 ? breakAt : size;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest.trim()) chunks.push(rest);
  return chunks;
}
