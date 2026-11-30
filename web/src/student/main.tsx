import { render } from 'preact';
import type { Worksheet } from '@shared/model';
import { createDemoStudentApi, createStudentApi, type StudentApi } from '../api';
import { PREVIEW_KEY } from '../util';
import { StudentApp } from './StudentApp';
import '../styles.css';

const params = new URLSearchParams(window.location.search);
const app = document.getElementById('app')!;

function setup(): { api: StudentApi; worksheetId: string; storageKey: string } | null {
  if (params.has('preview')) {
    // Podgląd z edytora: karta w localStorage, ocena lokalna, nic nie jest zapisywane na serwerze.
    const raw = localStorage.getItem(PREVIEW_KEY);
    const ws = raw ? (JSON.parse(raw) as Worksheet) : undefined;
    return { api: createDemoStudentApi(ws), worksheetId: 'preview', storageKey: `kp:progress:preview:${Date.now()}` };
  }
  if (params.has('demo')) {
    return { api: createDemoStudentApi(), worksheetId: 'demo', storageKey: 'kp:progress:demo' };
  }
  const a = params.get('a');
  const k = params.get('k');
  if (!a || !k) return null;
  return { api: createStudentApi(a), worksheetId: k, storageKey: `kp:progress:${a}:${k}` };
}

const cfg = setup();
if (cfg) {
  render(<StudentApp {...cfg} />, app);
} else {
  render(
    <main class="student">
      <div class="card center">
        <h1>Niepełny link</h1>
        <p>Ten link do karty pracy jest niekompletny. Poproś nauczyciela o nowy.</p>
      </div>
    </main>,
    app,
  );
}
