// Minimalne atrapy usług Google Apps Script – tylko to, czego używa backend.
/* eslint-disable @typescript-eslint/no-explicit-any */

let seq = 0;
const nextId = (p: string) => `${p}${++seq}`;

class FakeIterator<T> {
  private i = 0;
  constructor(private items: T[]) {}
  hasNext() {
    return this.i < this.items.length;
  }
  next() {
    return this.items[this.i++];
  }
}

export class FakeBlob {
  constructor(
    public bytes: Buffer,
    public mime: string,
    public name = '',
  ) {}
  getDataAsString() {
    return this.bytes.toString('utf8');
  }
  getBytes() {
    return [...this.bytes];
  }
  getAs(mime: string) {
    return new FakeBlob(this.bytes, mime, this.name);
  }
  setName(n: string) {
    this.name = n;
    return this;
  }
  getName() {
    return this.name;
  }
}

export class FakeFile {
  id = nextId('file');
  parents: FakeFolder[] = [];
  constructor(
    public name: string,
    public content: Buffer,
    public mime: string,
  ) {}
  getId() {
    return this.id;
  }
  getName() {
    return this.name;
  }
  setName(n: string) {
    this.name = n;
    return this;
  }
  getUrl() {
    return `https://drive.google.com/file/d/${this.id}`;
  }
  getMimeType() {
    return this.mime;
  }
  getBlob() {
    return new FakeBlob(this.content, this.mime, this.name);
  }
  setContent(s: string) {
    this.content = Buffer.from(s, 'utf8');
    return this;
  }
  getParents() {
    return new FakeIterator(this.parents);
  }
  moveTo(folder: FakeFolder) {
    for (const p of this.parents) p.files = p.files.filter((f) => f !== this);
    this.parents = [folder];
    folder.files.push(this);
    return this;
  }
}

export class FakeFolder {
  id = nextId('folder');
  folders: FakeFolder[] = [];
  files: FakeFile[] = [];
  sharing = 'PRIVATE';
  trashed = false;
  constructor(
    private drive: FakeDrive,
    public name: string,
  ) {
    drive.folders.set(this.id, this);
  }
  getId() {
    return this.id;
  }
  getName() {
    return this.name;
  }
  setName(n: string) {
    this.name = n;
    return this;
  }
  getUrl() {
    return `https://drive.google.com/drive/folders/${this.id}`;
  }
  isTrashed() {
    return this.trashed;
  }
  createFolder(name: string) {
    const f = new FakeFolder(this.drive, name);
    this.folders.push(f);
    return f;
  }
  getFoldersByName(name: string) {
    return new FakeIterator(this.folders.filter((f) => f.name === name));
  }
  getFilesByName(name: string) {
    return new FakeIterator(this.files.filter((f) => f.name === name));
  }
  getFiles() {
    return new FakeIterator(this.files.slice());
  }
  createFile(a: FakeBlob | string, content?: string, mime?: string) {
    const file =
      a instanceof FakeBlob
        ? new FakeFile(a.name, a.bytes, a.mime)
        : new FakeFile(a, Buffer.from(content ?? '', 'utf8'), mime ?? 'text/plain');
    file.parents = [this];
    this.files.push(file);
    this.drive.files.set(file.id, file);
    return file;
  }
  setSharing(access: string) {
    if (this.drive.blockSharing && access !== 'PRIVATE') throw new Error('Domain policy');
    this.sharing = access;
    return this;
  }
}

export class FakeDrive {
  folders = new Map<string, FakeFolder>();
  files = new Map<string, FakeFile>();
  roots: FakeFolder[] = [];
  blockSharing = false;
  Access = { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', PRIVATE: 'PRIVATE', ANYONE: 'ANYONE' };
  Permission = { VIEW: 'VIEW', NONE: 'NONE', EDIT: 'EDIT' };
  createFolder(name: string) {
    const f = new FakeFolder(this, name);
    this.roots.push(f);
    return f;
  }
  getFolderById(id: string) {
    const f = this.folders.get(id);
    if (!f) throw new Error('No folder ' + id);
    return f;
  }
  getFileById(id: string) {
    const f = this.files.get(id);
    if (!f) throw new Error('No file ' + id);
    return f;
  }
  /** Wszystkie pliki (rekurencyjnie) w folderze. */
  walk(folder: FakeFolder, path = folder.name): { path: string; file: FakeFile }[] {
    return [
      ...folder.files.map((file) => ({ path: `${path}/${file.name}`, file })),
      ...folder.folders.flatMap((f) => this.walk(f, `${path}/${f.name}`)),
    ];
  }
}

let sheetSeq = 0;

export class FakeSheet {
  id = ++sheetSeq;
  rows: any[][] = [];
  hidden = false;
  frozen = 0;
  constructor(public name: string) {}
  getSheetId() {
    return this.id;
  }
  getName() {
    return this.name;
  }
  getLastRow() {
    return this.rows.length;
  }
  appendRow(row: any[]) {
    this.rows.push(row.slice());
    return this;
  }
  /** Formaty liczb: klucz "wiersz:kolumna" (1-based). */
  formats = new Map<string, string>();
  getRange(r: number, c: number, nr = 1, nc = 1) {
    const range = {
      setValues: (vals: any[][]) => {
        for (let i = 0; i < nr; i++) {
          this.rows[r - 1 + i] ??= [];
          for (let j = 0; j < nc; j++) this.rows[r - 1 + i][c - 1 + j] = vals[i][j];
        }
        return range;
      },
      getValues: () =>
        Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => this.rows[r - 1 + i]?.[c - 1 + j] ?? '')),
      setNumberFormat: (f: string) => {
        for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) this.formats.set(`${r + i}:${c + j}`, f);
        return range;
      },
    };
    return range;
  }
  insertColumnAfter(c: number) {
    for (const row of this.rows) if (row.length > c) row.splice(c, 0, '');
    return this;
  }
  setFrozenRows(n: number) {
    this.frozen = n;
  }
  hideSheet() {
    this.hidden = true;
  }
  clear() {
    this.rows = [];
  }
}

export class FakeSpreadsheet {
  id = nextId('ss');
  sheets: FakeSheet[] = [new FakeSheet('Arkusz1')];
  constructor(public name: string) {}
  getId() {
    return this.id;
  }
  getUrl() {
    return `https://docs.google.com/spreadsheets/d/${this.id}`;
  }
  getSheets() {
    return this.sheets.slice();
  }
  getSheetByName(n: string) {
    return this.sheets.find((s) => s.name === n) ?? null;
  }
  insertSheet(n: string) {
    const s = new FakeSheet(n);
    this.sheets.push(s);
    return s;
  }
  deleteSheet(s: FakeSheet) {
    this.sheets = this.sheets.filter((x) => x !== s);
  }
}

export function createGasEnv() {
  const drive = new FakeDrive();
  const spreadsheets = new Map<string, FakeSpreadsheet>();
  const props = new Map<string, string>();
  const mails: { to: string; subject: string; htmlBody: string }[] = [];
  const triggers: string[] = [];
  let lockHeld = false;

  const env = {
    console: { log() {}, warn() {}, error: (...a: unknown[]) => console.error(...a), info() {} },
    DriveApp: drive,
    SpreadsheetApp: {
      create(name: string) {
        const ss = new FakeSpreadsheet(name);
        spreadsheets.set(ss.id, ss);
        // Jak w Google: arkusz jest też plikiem na Dysku.
        const file = new FakeFile(name, Buffer.alloc(0), 'application/vnd.google-apps.spreadsheet');
        file.id = ss.id;
        drive.files.set(ss.id, file);
        return ss;
      },
      openById(id: string) {
        const ss = spreadsheets.get(id);
        if (!ss) throw new Error('No spreadsheet');
        return ss;
      },
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) ?? null,
        setProperty: (k: string, v: string) => {
          props.set(k, String(v));
        },
        deleteProperty: (k: string) => {
          props.delete(k);
        },
      }),
    },
    LockService: {
      getScriptLock: () => ({
        waitLock() {
          if (lockHeld) throw new Error('Zagnieżdżona blokada!');
          lockHeld = true;
        },
        releaseLock() {
          lockHeld = false;
        },
      }),
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      base64Decode: (s: string) => [...Buffer.from(s, 'base64')],
      newBlob: (data: string | number[], mime: string, name?: string) =>
        new FakeBlob(typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data), mime, name),
      formatDate: (d: Date, _tz: string, fmt: string) => {
        const p = (n: number) => String(n).padStart(2, '0');
        return fmt
          .replace('yyyy', String(d.getFullYear()))
          .replace('MM', p(d.getMonth() + 1))
          .replace('dd', p(d.getDate()))
          .replace('HH', p(d.getHours()))
          .replace('mm', p(d.getMinutes()));
      },
    },
    Session: {
      getScriptTimeZone: () => 'Europe/Warsaw',
      getEffectiveUser: () => ({ getEmail: () => 'nauczyciel@example.com' }),
    },
    MailApp: {
      quota: 100,
      getRemainingDailyQuota() {
        return this.quota;
      },
      sendEmail(m: { to: string; subject: string; htmlBody: string }) {
        mails.push(m);
        this.quota--;
      },
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (content: string) => ({
        content,
        setMimeType() {
          return this;
        },
      }),
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.map((h) => ({ getHandlerFunction: () => h })),
      newTrigger: (h: string) => {
        const chain: any = {
          timeBased: () => chain,
          everyDays: () => chain,
          atHour: () => chain,
          create: () => triggers.push(h),
        };
        return chain;
      },
    },
  };
  return { env, drive, spreadsheets, props, mails, triggers };
}
