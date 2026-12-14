# PDF Insight

Aplikacja przyjmuje plik PDF i zwraca streszczenie oraz ustrukturyzowane dane (JSON).

**Demo:** https://laskaaad.github.io/pdf-insight/

![Wynik analizy](docs/screenshot.png)

Zrzut przedstawia analizę syntetycznej faktury z `e2e/fixtures` (dane zmyślone).

## Jak to działa

```
Przeglądarka (React, GitHub Pages)
  pdf.js: tekst każdej strony z oznaczeniem [strona N]
  strony bez warstwy tekstowej (skany): obraz JPEG, najwyżej 5
        │  POST /api/analyze (tekst + obrazy skanów, bez pliku PDF)
        ▼
Cloudflare Worker: CORS, limit zapytań, limit rozmiaru, klucz API w sekretach
  podział długiego tekstu na fragmenty → model → walidacja Zod (1 ponowienie)
  → kontrola faktów w kodzie → łączenie fragmentów
        │
        ▼
API zgodne z OpenAI (domyślnie OpenAI, model gpt-6-luna)
```

| Decyzja                                     | Powód                                                                                                |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| PDF czytany w przeglądarce                  | Do serwera trafia tekst, nie cały plik: mniej danych i mniejszy koszt.                               |
| Wspólny schemat Zod (`shared/`)             | Ta sama definicja waliduje odpowiedź modelu w Workerze i wynik w przeglądarce.                       |
| Nazwa pliku i liczba stron spoza modelu     | Model nie może ich zmyślić.                                                                          |
| Kontrola faktów (`worker/src/ground.ts`)    | Kwota lub data spoza tekstu dokumentu jest usuwana; fakt ze skanu musi się powtórzyć w streszczeniu. |
| Listy z fragmentów łączone w kodzie         | Końcowe wywołanie modelu nie może zgubić ani dopisać kwot i dat.                                     |
| Skany jako obrazy dla modelu, nie Tesseract | Brak dużego modelu OCR w przeglądarce; model z obsługą obrazów czyta aneksy.                         |
| Dostawca AI w zmiennych środowiskowych      | Zmiana dostawcy lub modelu bez zmian w kodzie.                                                       |

## Format wyniku

Zgodny ze schematem z briefu (`shared/schema.ts`). Brak informacji to `null` (pola
pojedyncze: `title`, `date`) albo `[]` (listy). Daty `YYYY-MM-DD`, waluty ISO 4217, język
ISO 639-1, `summary` ma 3–5 zdań (sprawdzane w kodzie, `shared/sentences.ts`), `keyPoints`
3–7 pozycji. Dodatkowe pole: `page` przy kwotach i datach (strona źródłowa, jeśli model ją
podał). Gdy odpowiedź modelu nie przejdzie walidacji, Worker pyta jeszcze raz z opisem błędów;
po drugiej porażce użytkownik widzi komunikat i przycisk ponowienia. Ta sama jedna ponowna
próba obejmuje timeout, błąd sieci i błąd 5xx dostawcy.

## Zakres

| Wymaganie             | Stan                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| F-01 – F-07 (MUST)    | Zrobione.                                                                                         |
| F-08 Długie dokumenty | Fragmenty po 48 000 znaków, łączenie w kodzie, limit 200 000 znaków.                              |
| F-09 Historia         | 10 ostatnich wyników w `localStorage`, z przyciskiem czyszczenia.                                 |
| F-10 OCR              | Częściowo: do 5 stron-skanów trafia do modelu jako obrazy. Nadmiar: ostrzeżenie z numerami stron. |

## Bezpieczeństwo

- Klucz API istnieje tylko w sekretach Workera (lokalnie w `worker/.dev.vars`, poza gitem).
- CORS wpuszcza tylko adresy z `ALLOWED_ORIGINS`; zapytanie bez nagłówka `Origin` dostaje 403.
- Limit 10 analiz na minutę z jednego adresu IP i wspólny limit 20 analiz na minutę dla
  wszystkich adresów (licznik Cloudflare liczony w danej lokalizacji). Bez skonfigurowanych
  limiterów Worker odmawia pracy (503), zamiast wpuszczać do płatnego API bez ograniczeń.
- Limity: PDF 10 MB (przeglądarka, plus sprawdzenie nagłówka `%PDF-`), body zapytania liczone
  w bajtach, 200 000 znaków tekstu, 5 obrazów, 100 s na całą analizę, 45 s na wywołanie modelu.
- Treść dokumentu trafia do modelu między losowymi znacznikami `<document-xxxxxxxx>`, a prompt
  systemowy każe traktować ją jako dane. To ogranicza prompt injection, ale go nie wyklucza;
  dlatego kwoty i daty są dodatkowo sprawdzane z tekstem w kodzie.
- Odpowiedzi API mają `Cache-Control: no-store`; błędy nie zawierają treści dokumentu ani
  szczegółów dostawcy. Logi Workera zawierają tylko nazwy pól, które nie przeszły walidacji.
- Brak `dangerouslySetInnerHTML`; wynik modelu jest renderowany jako tekst.
- Aplikacja informuje przed wgraniem, że treść pliku trafia do zewnętrznego API AI, a w historii
  – że wyniki zostają w przeglądarce.

## Uruchomienie lokalne

Wymagany Node 24.

```bash
npm ci
cp .env.example .env            # VITE_API_URL=http://localhost:8787
```

Utwórz `worker/.dev.vars`:

```
LLM_API_KEY=twój-klucz
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-6-luna
LLM_SERVICE_TIER=priority
ALLOWED_ORIGINS=http://localhost:5173
```

| Zmienna            | Gdzie                        | Opis                                                                           |
| ------------------ | ---------------------------- | ------------------------------------------------------------------------------ |
| `VITE_API_URL`     | `.env`, zmienna repo GitHub  | Publiczny adres Workera (bez klucza).                                          |
| `LLM_API_KEY`      | sekret Workera               | Klucz dostawcy AI. Nigdy we frontendzie.                                       |
| `LLM_BASE_URL`     | `wrangler.toml`              | Adres API zgodnego z OpenAI.                                                   |
| `LLM_MODEL`        | `wrangler.toml`              | Nazwa modelu.                                                                  |
| `LLM_SERVICE_TIER` | `wrangler.toml` (opcjonalna) | `priority`: szybsza obsługa OpenAI, ok. 2x droższa. Usuń dla innych dostawców. |
| `ALLOWED_ORIGINS`  | `wrangler.toml`              | Dozwolone originy, oddzielone przecinkami.                                     |
| `GIT_SHA`          | ustawiane przez `deploy:api` | Commit wdrożonego Workera, widoczny w `/api/health`.                           |

```bash
npm run dev:api   # terminal 1: Worker na :8787
npm run dev       # terminal 2: aplikacja na :5173
```

## Testy

```bash
npm run lint        # ESLint + Prettier
npx tsc -b          # TypeScript strict
npm test            # Vitest: schemat, licznik zdań, kontrola faktów, retry, handler Workera, klient
npx playwright install chromium   # raz, przeglądarka dla testów E2E
npm run test:e2e    # Playwright na zbudowanej aplikacji; API AI podstawione, PDF-y syntetyczne
npx playwright test --config playwright.prod.config.ts   # test publicznego demo z prawdziwym AI
```

PDF-y testowe w `e2e/fixtures` są w repozytorium. Odtwarza je `scripts/make-fixtures.py`
(Python i `pip install pymupdf`, potrzebne tylko do zmiany plików): faktura po
angielsku, raport bez kwot, dokument z wstrzykniętymi poleceniami, dokument ze skanem i
fałszywy PDF (w dokumencie z poleceniami jest też podrobiony znacznik strony skanu). CI uruchamia lint, testy jednostkowe, E2E i build przed publikacją.

## Wdrożenie

1. Worker: `npx wrangler login`, `npx wrangler secret put LLM_API_KEY --config worker/wrangler.toml`,
   `npm run deploy:api` (skrypt odmawia przy niezacommitowanych zmianach i zapisuje commit).
2. W repozytorium GitHub: zmienna `VITE_API_URL` (adres Workera), Pages → źródło „GitHub Actions”.
3. Push na `main` uruchamia lint, testy, E2E, build i publikację.
4. Kontrola: `curl https://pdf-insight-api.jakublaskowski.workers.dev/api/health` pokazuje commit
   Workera.

## Znane ograniczenia

- Model może się pomylić. Kontrola faktów usuwa kwoty i daty spoza tekstu, ale nie sprawdza
  opisów (`context`), streszczenia ani tego, czy kwota została dobrze zinterpretowana.
- Kontrola faktów może usunąć prawdziwą kwotę zapisaną nietypowo (np. słownie). Daty rozpoznaje
  w zapisach liczbowych, z nazwą miesiąca po polsku, angielsku, niemiecku i francusku oraz w
  zakresach („od 1 kwietnia do 30 czerwca 2026”); dla
  innych zapisów dat nie filtruje.
- Faktów ze skanów nie da się sprawdzić z tekstem. Zostają, gdy model wskaże stronę skanu i powtórzy
  tę samą wartość w streszczeniu lub kluczowych punktach; inne fakty ze skanu są usuwane.
- Skany ponad limit 5 stron są pomijane, aplikacja pokazuje ich numery. Bez OCR w przeglądarce.
- 12-stronicowa umowa ze skanem: ok. 20–23 s na demo (prawie cały czas to odpowiedź modelu);
  typowe dokumenty 3–8 s. Model działa z `reasoning_effort: low` i szybszą obsługą
  (`LLM_SERVICE_TIER=priority`, ok. 2x droższą za token); pomiary w `AI_LOG.md`.
- Liczba zdań jest liczona heurystycznie (skróty, inicjały, kwoty, daty).
- Nagłówek `Origin` można sfałszować poza przeglądarką; przed nadużyciem chronią limity.
- Nie ma dziennego limitu kosztów (wymagałby osobnej bazy, np. KV), są limity na minutę. Konto API
  jest zasilane z góry, bez automatycznego doładowania: uporczywe nadużycie może wyczerpać środki i
  wyłączyć demo (aplikacja pokazuje wtedy komunikat o wyczerpanym budżecie), ale nie wygeneruje
  kosztów ponad saldo.
- Długie dokumenty są dzielone na fragmenty po 48 000 znaków, analizowane równolegle i scalane.
  Zmierzone na demo: 187 tys. znaków w ok. 21 s (limit to 100 s).
- Historia (10 pozycji) zostaje w `localStorage` tej przeglądarki.
