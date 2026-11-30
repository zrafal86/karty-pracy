import { useState } from 'preact/hooks';
import { copyScriptCode } from './script';

interface Props {
  onRecheck: () => Promise<void>;
}

/** Ostrzeżenie, że wdrożony skrypt Apps Script jest starszy niż edytor, z instrukcją aktualizacji. */
export function UpdateBanner({ onRecheck }: Props) {
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    setError(null);
    try {
      await copyScriptCode();
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Nie udało się skopiować kodu. Otwórz plik apps-script.js i skopiuj go ręcznie.');
    }
  }

  async function recheck() {
    setChecking(true);
    setError(null);
    try {
      await onRecheck();
    } finally {
      setChecking(false);
    }
  }

  return (
    <div class="card update-banner stack" role="alert">
      <p>
        <b>⚠️ Twój skrypt Google Apps Script jest nieaktualny.</b> Edytor ma nowsze funkcje (np. nowe typy pytań), których
        stary skrypt nie zna – zapis takiej karty może się nie udać. Zaktualizuj skrypt:
      </p>
      <ol class="stack">
        <li>
          <button type="button" onClick={copy}>
            {copied ? '✓ Skopiowano' : '📋 Kopiuj kod skryptu'}
          </button>{' '}
          i w edytorze Apps Script wklej go w miejsce <b>całej</b> zawartości pliku <code>Kod.gs</code>. Zapisz (Ctrl+S).
        </li>
        <li>
          Kliknij <b>Wdróż → Zarządzaj wdrożeniami</b>, potem ikonę ołówka, w polu „Wersja” wybierz <b>Nowa wersja</b> i
          kliknij <b>Wdróż</b>. Adres aplikacji się nie zmienia, nie trzeba też ponownie uruchamiać <code>setup</code>.
        </li>
      </ol>
      {error && <p class="error">{error}</p>}
      <div class="row">
        <button type="button" class="secondary" disabled={checking} onClick={recheck}>
          {checking ? 'Sprawdzam…' : 'Sprawdź ponownie'}
        </button>
      </div>
    </div>
  );
}
