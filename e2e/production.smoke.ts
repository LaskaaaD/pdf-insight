import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { analysisSchema } from '../shared/schema';

const files = (process.env.SMOKE_FILES ?? 'invoice-en.pdf,mixed-scan.pdf').split(',');

for (const name of files) {
  test(`prawdziwa analiza na demo: ${name}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto('./');
    const path = /[\\/]/.test(name)
      ? name
      : fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
    const started = Date.now();
    await page.getByLabel(/wybierz plik/).setInputFiles(path);
    await expect(page.locator('#result-title')).toBeVisible({ timeout: 110_000 });
    const seconds = (Date.now() - started) / 1000;
    info.annotations.push({ type: 'czas', description: `${seconds.toFixed(1)} s` });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Pobierz .json' }).click();
    const json: unknown = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
    const analysis = analysisSchema.parse(json);
    expect(analysis.document.fileName).toBe(name.split(/[\\/]/).pop());
    expect(errors).toEqual([]);
  });
}
