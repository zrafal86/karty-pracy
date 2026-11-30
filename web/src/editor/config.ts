export interface EditorConfig {
  deploymentId: string;
  token: string;
  email?: string;
  sheetUrl?: string;
  rootFolderUrl?: string;
}

const KEY = 'kp:config';

export function loadConfig(): EditorConfig | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as EditorConfig) : null;
  } catch {
    return null;
  }
}

export function saveConfig(c: EditorConfig | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify(c));
  else localStorage.removeItem(KEY);
}

const DRAFT_KEY = 'kp:draft';

export interface Draft {
  id?: string;
  text: string;
  savedAt: number;
}

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(d: Draft | null) {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* brak miejsca */
  }
}
