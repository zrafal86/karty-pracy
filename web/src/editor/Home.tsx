import { useEffect, useState } from 'preact/hooks';
import { studentLink, type TeacherApi, type WorksheetSummary } from '../api';
import type { EditorConfig } from './config';
import { ShareDialog } from './ShareDialog';

interface Props {
  api: TeacherApi;
  config: EditorConfig;
  onNew: () => void;
  onEdit: (id: string) => void;
  onDisconnect: () => void;
}

export function Home({ api, config, onNew, onEdit, onDisconnect }: Props) {
  const [items, setItems] = useState<WorksheetSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<WorksheetSummary | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = () =>
    api
      .list()
      .then((list) => {
        setItems(list);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Nie udało się wczytać listy.'));

  useEffect(() => {
    reload();
  }, [api]);

  async function toggleShare(w: WorksheetSummary) {
    setBusy(w.id);
    try {
      await api.setSharing(w.id, !w.shared);
      await reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Nie udało się zmienić udostępniania.');
    } finally {
      setBusy(null);
    }
  }

  async function toggleClosed(w: WorksheetSummary) {
    setBusy(w.id);
    try {
      await api.setClosed(w.id, !w.manuallyClosed);
      await reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Nie udało się zmienić statusu.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div class="editor-header">
        <h1>Moje karty pracy</h1>
        <div class="row">
          {config.sheetUrl && (
            <a class="btn" href={config.sheetUrl} target="_blank" rel="noopener">
              📊 Arkusz z wynikami
            </a>
          )}
          {config.rootFolderUrl && (
            <a class="btn" href={config.rootFolderUrl} target="_blank" rel="noopener">
              📁 Folder na Dysku
            </a>
          )}
          <button type="button" class="primary" onClick={onNew}>
            + Nowa karta
          </button>
        </div>
      </div>

      <div class="card">
        {error && (
          <p class="error">
            {error}{' '}
            <button type="button" class="link" onClick={reload}>
              Spróbuj ponownie
            </button>
          </p>
        )}
        {!items && !error && <span class="spinner big" />}
        {items && items.length === 0 && (
          <div class="center stack">
            <p>Nie masz jeszcze żadnej karty pracy.</p>
            <button type="button" class="primary" onClick={onNew}>
              Utwórz pierwszą kartę
            </button>
          </div>
        )}
        {items && items.length > 0 && (
          <table class="list">
            <thead>
              <tr>
                <th>Karta</th>
                <th>Termin</th>
                <th>Odpowiedzi</th>
                <th>Status</th>
                <th>Wyniki</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((w) => (
                <tr key={w.id}>
                  <td>
                    <button type="button" class="link" onClick={() => onEdit(w.id)}>
                      {w.title}
                    </button>
                  </td>
                  <td>{w.deadline ?? '—'}</td>
                  <td>{w.submissions}</td>
                  <td>
                    <span class={`badge ${w.closed ? 'closed' : ''}`}>{w.closed ? 'zamknięta' : 'otwarta'}</span>
                  </td>
                  <td class="small">
                    {w.folderUrl && (
                      <a href={w.folderUrl} target="_blank" rel="noopener">
                        folder
                      </a>
                    )}
                    <br />
                    <label class="row" title="Każdy, kto ma link, może przeglądać folder z wynikami (wygasa automatycznie)">
                      <input type="checkbox" checked={w.shared} disabled={busy === w.id} onChange={() => toggleShare(w)} />
                      link do folderu
                      {w.shared && w.shareUntil && <span class="hint">do {w.shareUntil}</span>}
                    </label>
                  </td>
                  <td>
                    <div class="row" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" disabled={w.closed} onClick={() => setShare(w)}>
                        🔗 Link
                      </button>
                      <button type="button" disabled={busy === w.id} onClick={() => toggleClosed(w)}>
                        {w.manuallyClosed ? 'Otwórz' : 'Zamknij'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p class="hint" style={{ marginTop: '1.5rem' }}>
        Połączono z kontem {config.email ?? 'Google'}.{' '}
        <button type="button" class="link" onClick={() => confirm('Odłączyć to konto w tej przeglądarce?') && onDisconnect()}>
          Odłącz
        </button>
      </p>

      {share && (
        <ShareDialog title={share.title} link={studentLink(config.deploymentId, share.id)} onClose={() => setShare(null)} />
      )}
    </div>
  );
}
