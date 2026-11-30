import { useEffect, useMemo, useState } from 'preact/hooks';
import { serializeWorksheet } from '@shared/textFormat';
import { createTeacherApi, type TeacherApi } from '../api';
import { loadConfig, loadDraft, saveConfig, type EditorConfig } from './config';
import { Home } from './Home';
import { isScriptOutdated } from './script';
import { SetupWizard } from './SetupWizard';
import { UpdateBanner } from './UpdateBanner';
import { NEW_TEMPLATE, WorksheetEditor } from './WorksheetEditor';

type Route = { name: 'home' } | { name: 'new' } | { name: 'edit'; id: string } | { name: 'setup' };

function parseRoute(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  if (h === 'nowa') return { name: 'new' };
  if (h === 'konfiguracja') return { name: 'setup' };
  const m = /^karta\/([a-z0-9]+)$/.exec(h);
  if (m) return { name: 'edit', id: m[1] };
  return { name: 'home' };
}

const navigate = (hash: string) => {
  window.location.hash = hash;
};

export function EditorApp() {
  const [config, setConfig] = useState<EditorConfig | null>(loadConfig);
  const [route, setRoute] = useState<Route>(parseRoute);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    const on = () => setRoute(parseRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const api = useMemo(() => (config ? createTeacherApi(config.deploymentId, config.token) : null), [config]);
  const { outdated, recheck } = useScriptCheck(api);

  const connect = (c: EditorConfig) => {
    saveConfig(c);
    setConfig(c);
    setDemo(false);
    navigate('/');
  };

  let content;
  if (route.name === 'setup' || (!config && !demo)) {
    content = <SetupWizard onDone={connect} onDemo={config ? undefined : () => (setDemo(true), navigate('nowa'))} />;
  } else if (route.name === 'edit' && api) {
    content = <LoadAndEdit key={route.id} id={route.id} config={config!} />;
  } else if (route.name === 'new' || !api) {
    const draft = loadDraft();
    const text = draft && !draft.id ? draft.text : NEW_TEMPLATE;
    content = (
      <>
        {!api && (
          <p class="card warn" style={{ marginBottom: '1rem' }}>
            Tryb próbny: możesz tworzyć kartę i oglądać podgląd ucznia. Aby zapisać kartę i wysłać link uczniom,{' '}
            <button type="button" class="link" onClick={() => setDemo(false)}>
              podłącz Dysk Google
            </button>
            .
          </p>
        )}
        <WorksheetEditor
          key="new"
          initialText={text}
          api={api}
          deploymentId={config?.deploymentId ?? null}
          onBack={() => (api ? navigate('/') : setDemo(false))}
          onSaved={(id) => history.replaceState(null, '', `#karta/${id}`)}
        />
      </>
    );
  } else {
    content = (
      <Home
        api={api}
        config={config!}
        onNew={() => navigate('nowa')}
        onEdit={(id) => navigate(`karta/${id}`)}
        onDisconnect={() => {
          saveConfig(null);
          setConfig(null);
        }}
      />
    );
  }

  return (
    <main class="editor">
      {outdated && route.name !== 'setup' && <UpdateBanner onRecheck={recheck} />}
      {content}
    </main>
  );
}

/** Pyta wdrożony skrypt o jego wersję; `outdated` = edytor jest nowszy niż skrypt. */
function useScriptCheck(api: TeacherApi | null) {
  const [outdated, setOutdated] = useState(false);
  const recheck = async () => {
    if (!api) return setOutdated(false);
    try {
      setOutdated(isScriptOutdated((await api.ping()).build));
    } catch {
      /* brak połączenia itp. – błędy pokażą się przy właściwych akcjach */
    }
  };
  useEffect(() => {
    recheck();
  }, [api]);
  return { outdated, recheck };
}

function LoadAndEdit({ id, config }: { id: string; config: EditorConfig }) {
  const api = useMemo(() => createTeacherApi(config.deploymentId, config.token), [config]);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const draft = loadDraft();
    api
      .load(id)
      .then((r) => setText(draft?.id === id ? draft.text : r.text || serializeWorksheet(r.worksheet)))
      .catch((e) => setError(e instanceof Error ? e.message : 'Nie udało się wczytać karty.'));
  }, [api, id]);

  if (error)
    return (
      <div class="card">
        <p class="error">{error}</p>
        <button type="button" onClick={() => navigate('/')}>
          ← Moje karty
        </button>
      </div>
    );
  if (text === null) return <span class="spinner big" />;
  return (
    <WorksheetEditor
      initialId={id}
      initialText={text}
      api={api}
      deploymentId={config.deploymentId}
      onBack={() => navigate('/')}
      onSaved={() => {}}
    />
  );
}
