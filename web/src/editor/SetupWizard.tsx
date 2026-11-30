import { useState } from 'preact/hooks';
import { createTeacherApi, deploymentIdFrom } from '../api';
import type { EditorConfig } from './config';

export function SetupWizard({ onDone, onDemo }: { onDone: (c: EditorConfig) => void; onDemo?: () => void }) {
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    setError(null);
    try {
      const res = await fetch('./apps-script.js');
      if (!res.ok) throw new Error();
      await navigator.clipboard.writeText(await res.text());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Nie udało się skopiować kodu. Otwórz plik apps-script.js i skopiuj go ręcznie.');
    }
  }

  async function connect(e: Event) {
    e.preventDefault();
    setError(null);
    const deploymentId = deploymentIdFrom(url);
    if (!deploymentId) {
      setError('To nie wygląda na adres aplikacji internetowej Apps Script (…/macros/s/…/exec).');
      return;
    }
    setBusy(true);
    try {
      const info = await createTeacherApi(deploymentId, token.trim()).ping();
      onDone({ deploymentId, token: token.trim(), ...info });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się połączyć.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="card stack" style={{ maxWidth: 760, margin: '0 auto' }}>
      <h2>Podłącz swój Dysk Google</h2>
      <p>
        Wyniki uczniów trafiają do <b>Twojego</b> Dysku Google i na Twój e-mail. Do tego służy mały skrypt, który
        uruchamiasz na swoim koncie. Konfiguracja zajmuje około 5 minut i robisz ją tylko raz.
      </p>
      <ol class="stack">
        <li>
          Otwórz{' '}
          <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">
            nowy projekt Apps Script
          </a>{' '}
          (zaloguj się kontem Google, na które mają trafiać wyniki).
        </li>
        <li>
          <button type="button" onClick={copyCode}>
            {copied ? '✓ Skopiowano' : '📋 Kopiuj kod skryptu'}
          </button>{' '}
          i wklej go w miejsce całej zawartości pliku <code>Kod.gs</code>. Zapisz (Ctrl+S).
        </li>
        <li>
          Wybierz z listy funkcję <code>setup</code> i kliknij <b>Uruchom</b>. Zaakceptuj uprawnienia (Dysk, Arkusze,
          wysyłanie e-maili). W dzienniku wykonania pojawi się <b>TOKEN NAUCZYCIELA</b>, który skopiujesz w kroku 5.
        </li>
        <li>
          Kliknij <b>Wdróż → Nowe wdrożenie</b>, a jako typ wybierz <b>Aplikacja internetowa</b>. Ustaw „Wykonaj jako:{' '}
          <b>Ja</b>” i „Kto ma dostęp: <b>Każdy</b>”. Po wdrożeniu skopiuj adres URL aplikacji.
        </li>
        <li>
          <form class="stack" onSubmit={connect}>
            <label class="field">
              Adres aplikacji internetowej
              <input
                type="url"
                placeholder="https://script.google.com/macros/s/…/exec"
                value={url}
                onInput={(e) => setUrl(e.currentTarget.value)}
                required
              />
            </label>
            <label class="field">
              Token nauczyciela
              <input type="password" value={token} onInput={(e) => setToken(e.currentTarget.value)} required />
            </label>
            {error && <p class="error">{error}</p>}
            <div class="row">
              <button type="submit" class="primary" disabled={busy}>
                {busy ? 'Łączę…' : 'Połącz'}
              </button>
              {onDemo && (
                <button type="button" class="secondary" onClick={onDemo}>
                  Najpierw wypróbuję edytor (bez zapisywania)
                </button>
              )}
            </div>
          </form>
        </li>
      </ol>
      <p class="hint">
        Konto szkolne (Google Workspace) może blokować dostęp „Każdy”. W takim przypadku użyj prywatnego konta Google
        albo poproś administratora o zgodę.
      </p>
    </div>
  );
}
