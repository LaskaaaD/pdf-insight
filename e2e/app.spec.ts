import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page, type Route } from '@playwright/test';

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const API = 'https://api.test/api/analyze';

interface SentRequest {
  fileName: string;
  pages: number;
  text: string;
  images: string[];
}

/** Udaje backend: zwraca poprawny wynik i zapamiętuje, co dostał. */
function fakeAnalysis(request: SentRequest) {
  return {
    document: {
      fileName: request.fileName,
      pages: request.pages,
      language: 'en',
      type: 'faktura',
      title: '<script>alert(1)</script> Bardzo długi tytuł bez spacji ' + 'X'.repeat(120),
      date: '2031-07-04',
    },
    summary: 'Pierwsze zdanie. Drugie zdanie. Trzecie zdanie.',
    keyPoints: ['Punkt pierwszy', 'Punkt drugi', 'Punkt trzeci'],
    entities: { organizations: ['Bluefin Analytics Ltd'], people: ['Priya Raman'] },
    amounts: [{ value: 4200, currency: 'GBP', context: 'audit, net' }],
    dates: [{ date: '2031-07-18', context: 'due date' }],
    keywords: ['invoice'],
  };
}

async function stubApi(page: Page, statuses: number[] = []) {
  const sent: SentRequest[] = [];
  await page.route(API, async (route: Route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 });
    const body = route.request().postDataJSON() as SentRequest;
    sent.push(body);
    const status = statuses.shift() ?? 200;
    const payload = status === 200 ? fakeAnalysis(body) : { error: 'Usługa AI zwróciła błąd.' };
    await route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(payload),
    });
  });
  return sent;
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('./');
  await expect(page.getByText('Nie wybrano jeszcze dokumentu.')).toBeVisible();
  await expect(page.getByText(/wysyłany do zewnętrznego API AI/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('analiza z wyboru pliku: wynik, JSON i pobranie zgodne z wynikiem', async ({ page }) => {
  const sent = await stubApi(page);
  await page.getByLabel(/wybierz plik/).setInputFiles(fixture('invoice-en.pdf'));

  const title = page.locator('#result-title');
  await expect(title).toBeVisible();
  await expect(title).toBeFocused();
  // Tekst z modelu jest tekstem, nie HTML-em.
  await expect(title).toContainText('<script>');
  await expect(page.getByText(/język: angielski/)).toBeVisible();
  expect(sent[0]?.text).toContain('[strona 1]');
  expect(sent[0]?.text).toContain('INVOICE');
  expect(sent[0]?.images).toEqual([]);

  await page.getByText('Podgląd JSON').click();
  await expect(page.getByLabel('Wynik w formacie JSON')).toContainText('"currency": "GBP"');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz .json' }).click();
  const file = await (await download).path();
  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(fakeAnalysis(sent[0] as SentRequest));
  expect((await download).suggestedFilename()).toBe('invoice-en.json');
});

test('tekst PDF udający znacznik skanu jest rozbrajany przed wysłaniem', async ({ page }) => {
  const sent = await stubApi(page);
  await page.getByLabel(/wybierz plik/).setInputFiles(fixture('injection-pl.pdf'));
  await expect(page.locator('#result-title')).toBeVisible();
  expect(sent[0]?.text).toContain('(strona 9: skan');
  expect(sent[0]?.text).not.toContain('[strona 9');
  expect(sent[0]?.images).toEqual([]);
});

test('przeciągnij i upuść', async ({ page }) => {
  await stubApi(page);
  const bytes = [...readFileSync(fixture('report-pl.pdf'))];
  const data = await page.evaluateHandle((content) => {
    const transfer = new DataTransfer();
    const file = new File([new Uint8Array(content)], 'raport.pdf', { type: 'application/pdf' });
    transfer.items.add(file);
    return transfer;
  }, bytes);
  await page.locator('.dropzone').dispatchEvent('drop', { dataTransfer: data });
  await expect(page.locator('#result-title')).toBeVisible();
  await expect(page.getByText('2 str.')).toBeVisible();
});

test('skan bez warstwy tekstowej trafia do API jako obraz', async ({ page }) => {
  const sent = await stubApi(page);
  await page.getByLabel(/wybierz plik/).setInputFiles(fixture('mixed-scan.pdf'));
  await expect(page.locator('#result-title')).toBeVisible();
  expect(sent[0]?.images).toHaveLength(1);
  expect(sent[0]?.images[0]).toMatch(/^data:image\/jpeg;base64,/);
  expect(sent[0]?.text).toContain('[strona 2: skan w załączonym obrazie 1]');
});

test('odrzuca fałszywy PDF, pusty i za duży plik bez wywołania API', async ({ page }) => {
  const sent = await stubApi(page);
  const input = page.getByLabel(/wybierz plik/);
  await input.setInputFiles(fixture('fake.pdf'));
  await expect(page.getByRole('alert')).toContainText('nie jest prawdziwym PDF');
  await input.setInputFiles({
    name: 'pusty.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(0),
  });
  await expect(page.getByRole('alert')).toContainText('pusty');
  const big = Buffer.alloc(10 * 1024 * 1024 + 1, 0x20);
  big.write('%PDF-1.7');
  await input.setInputFiles({ name: 'duzy.pdf', mimeType: 'application/pdf', buffer: big });
  await expect(page.getByRole('alert')).toContainText('10 MB');
  await input.setInputFiles({ name: 'obraz.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert')).toContainText('tylko pliki PDF');
  expect(sent).toHaveLength(0);
});

test('błąd serwera pokazuje komunikat i pozwala ponowić bez odświeżania', async ({ page }) => {
  const sent = await stubApi(page, [500]);
  await page.getByLabel(/wybierz plik/).setInputFiles(fixture('invoice-en.pdf'));
  await expect(page.getByRole('alert')).toContainText('Usługa AI zwróciła błąd.');
  await page.getByRole('button', { name: 'Spróbuj ponownie' }).click();
  await expect(page.locator('#result-title')).toBeVisible();
  expect(sent).toHaveLength(2);
});

for (const width of [360, 390, 768, 1440]) {
  test(`brak poziomego przewijania przy ${width}px z wynikiem`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await stubApi(page);
    await page.getByLabel(/wybierz plik/).setInputFiles(fixture('invoice-en.pdf'));
    await page.getByText('Podgląd JSON').click();
    await expect(page.getByLabel('Wynik w formacie JSON')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('obsługa klawiaturą: pole pliku i przyciski są osiągalne tabulatorem', async ({ page }) => {
  await stubApi(page);
  // Ukryte wizualnie pole pliku nadal dostaje fokus z klawiatury, a fokus widać na przycisku.
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Tab');
    if (
      await page.evaluate(
        () => (document.activeElement as HTMLInputElement | null)?.type === 'file',
      )
    )
      break;
  }
  expect(await page.evaluate(() => (document.activeElement as HTMLInputElement).type)).toBe('file');
  await expect(page.locator('.pick')).toHaveCSS('outline-style', 'solid');
  await page.getByLabel(/wybierz plik/).setInputFiles(fixture('invoice-en.pdf'));
  await expect(page.locator('#result-title')).toBeFocused();
  const reached = new Set<string>();
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    reached.add(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''));
  }
  expect([...reached].some((text) => text.includes('Podgląd JSON'))).toBe(true);
  expect([...reached].some((text) => text.includes('Pobierz .json'))).toBe(true);
});
