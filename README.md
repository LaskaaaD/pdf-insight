# PDF Insight

Aplikacja przyjmuje plik PDF i zwraca streszczenie oraz ustrukturyzowane dane (JSON).

**Demo:** https://laskaaad.github.io/pdf-insight/

![Wynik analizy](docs/screenshot.png)

Zrzut pochodzi z lokalnego uruchomienia na testowej, fikcyjnej umowie.

## Architektura

```
Przeglądarka (React, GitHub Pages)
  pdf.js: tekst stron, skany jako obrazy JPEG
        │  POST /api/analyze
        ▼
Cloudflare Worker: CORS, limit zapytań i rozmiaru, klucz API w sekretach
  podział na fragmenty → LLM → walidacja Zod (1 ponowienie) → łączenie
        │
        ▼
API zgodne z OpenAI (domyślnie Gemini)
```

| Decyzja                                           | Powód                                                                    |
| ------------------------------------------------- | ------------------------------------------------------------------------ |
| PDF czytany w przeglądarce                        | Do serwera trafia tekst, a nie cały plik; mniejszy koszt i mniej danych. |
| Wspólny schemat Zod (`shared/`)                   | Ta sama definicja po stronie serwera i klienta.                          |
| Nazwa pliku i liczba stron spoza modelu           | Model nie może ich zmyślić.                                              |
| Kwoty, daty i nazwy z fragmentów łączone w kodzie | Końcowe wywołanie nie może ich zgubić.                                   |
| Dostawca AI w zmiennych środowiskowych            | Zmiana modelu bez zmian w kodzie.                                        |

## Zakres

F-01 do F-09 oraz F-10 w wersji ograniczonej: do 5 stron bez warstwy tekstowej jest wysyłanych
do modelu jako obrazy.

## Bezpieczeństwo

- Klucz API istnieje tylko w sekretach Workera (lokalnie w `worker/.dev.vars`, poza gitem).
- CORS wpuszcza tylko adresy z `ALLOWED_ORIGINS`; 10 zapytań na minutę z adresu IP.
- Limit: PDF 10 MB, 200 000 znaków tekstu, 5 obrazów.
- Treść dokumentu jest dla modelu danymi (znaczniki `<document>` i instrukcja systemowa).
  To ogranicza prompt injection, ale go nie wyklucza.
- Aplikacja nie używa `dangerouslySetInnerHTML` i ostrzega o wysyłaniu treści do API AI.

## Uruchomienie lokalne

Wymagany Node 24.

```bash
npm ci
cp .env.example .env            # VITE_API_URL=http://localhost:8787
```

Utwórz `worker/.dev.vars`:

```
LLM_API_KEY=twój-klucz
LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
LLM_MODEL=gemini-3.5-flash-lite
ALLOWED_ORIGINS=http://localhost:5173
```

```bash
npm run dev:api   # terminal 1
npm run dev       # terminal 2
npm test && npm run lint && npm run build
```

## Wdrożenie

1. `npx wrangler login`, `npm run deploy:api`,
   `npx wrangler secret put LLM_API_KEY --config worker/wrangler.toml`
2. W repozytorium GitHub: zmienna `VITE_API_URL` (adres Workera), Pages → źródło „GitHub Actions”.
3. Push na `main` uruchamia lint, testy, build i publikację.

## Znane ograniczenia

- Model może się pomylić; wynik trzeba sprawdzić przed użyciem.
- Przy dokumentach dzielonych na fragmenty kwoty o tej samej wartości i walucie oraz wpisy z tą samą
  datą są łączone w jeden.
- Skany ponad limit 5 stron są pomijane, aplikacja pokazuje ich numery.
- Walidacja sprawdza kształt danych, a nie liczbę zdań w streszczeniu ani zgodność faktów.
- Nagłówek `Origin` można sfałszować poza przeglądarką; przed nadużyciem chronią limity.
- Historia (10 pozycji) zostaje w `localStorage` tej przeglądarki.
