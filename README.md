# Karty pracy

Narzędzie do szybkiego tworzenia interaktywnych kart pracy. Nauczyciel pisze kartę w edytorze wizualnym albo
w prostym formacie tekstowym i wysyła uczniom link lub kod QR. Każdy uczeń przechodzi pytania do końca, a wyniki
trafiają na e-mail nauczyciela, do folderu na jego Dysku Google (PDF, przesłane pliki) i do arkusza z całą klasą.

**Instrukcja dla nauczyciela: [docs/INSTRUKCJA.md](docs/INSTRUKCJA.md)**

## Architektura

```
web/ (statyczna strona – GitHub Pages)        apps-script/ (Web App na koncie nauczyciela)
  index.html – edytor nauczyciela   ── save/list/load/share/close (token) ──►  definicje JSON na Drive
  k.html     – widok ucznia         ── GET sheet ─────────────────────────►  karta BEZ odpowiedzi
                                    ── upload (base64, osobno każdy plik) ─►  folder ucznia na Drive
                                    ── submit ────────────────────────────►  ocena na serwerze
                                                                             ├─ PDF + odpowiedzi.json
                                                                             ├─ wiersz w arkuszu
                                                                             └─ e-mail (od razu / dzienny)
shared/ – model, format tekstowy, ocenianie (TypeScript; ta sama logika w przeglądarce i w Apps Script)
```

- Nie ma własnego serwera ani bazy danych: każdy nauczyciel wdraża własną kopię skryptu, a dane uczniów zostają
  na jego Dysku.
- Klucz odpowiedzi nie trafia do przeglądarki ucznia, bo ocenia Apps Script.
- Żądania POST idą jako `text/plain`, żeby uniknąć preflight CORS, którego Apps Script nie obsługuje.

## Praca z kodem

```bash
npm install
npm run dev        # edytor: http://localhost:5173/ , uczeń (demo): http://localhost:5173/k.html?demo
npm test           # vitest: parser, ocenianie, UI (happy-dom), backend Apps Script w node:vm z atrapami Google
npm run build      # dist/ (strona) + web/public/apps-script.js (backend w jednym pliku do wklejenia)
```

| Ścieżka | Zawartość |
|---|---|
| `shared/model.ts` | typy: karta, pytania (10 typów, w tym symulowany e-mail), odpowiedzi, wynik |
| `shared/textFormat.ts` | parser i serializer formatu tekstowego (dwukierunkowe, błędy z numerami linii) |
| `shared/grading.ts` | ocenianie z punktami częściowymi, `toPublic` (karta bez odpowiedzi) |
| `shared/validate.ts` | walidacja i konwersje dla edytora wizualnego |
| `web/src/student/` | widok ucznia: start, pytanie po pytaniu, podsumowanie, upload plików |
| `web/src/editor/` | edytor: konfiguracja, lista kart, tryb tekst/wizualny, link i QR |
| `apps-script/*.js` | backend: router, setup, definicje, zgłoszenia, e-mail i zadanie dzienne |
| `scripts/build-gas.mjs` | składa backend i `shared` (esbuild, IIFE `Shared`) w jeden plik |

Na Windowsie uruchamiaj testy z katalogu zapisanego wielką literą dysku (`C:\…`). Przy `c:\…` Vitest ładuje
moduły dwa razy i zgłasza błąd `Cannot read properties of undefined (reading 'config')`.

### Wdrożenie strony

Workflow `.github/workflows/pages.yml` przy każdym pushu na `main` uruchamia testy, buduje projekt i publikuje
`dist/` na GitHub Pages. W ustawieniach repozytorium trzeba wybrać **Settings → Pages → Source: GitHub Actions**.

### Wdrożenie backendu przez clasp (opcjonalnie)

`npm run build:gas` tworzy `apps-script/Shared.js`. Katalog `apps-script/` (bez `*.test.ts` i `fakes.ts`) można wypchnąć
narzędziem `clasp push`, a manifest `appsscript.json` jest gotowy.
