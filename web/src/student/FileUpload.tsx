import { useRef, useState } from 'preact/hooks';
import type { PublicQuestion, UploadedFileRef } from '@shared/model';
import type { StudentApi } from '../api';
import { acceptAttr, blobToBase64, formatSize, isAllowed, kindsLabel, renameToJpeg, shrinkImage } from '../files';

export interface UploadContext {
  api: StudentApi;
  worksheetId: string;
  submissionId: string;
  student: { name: string; className: string };
}

type FileQ = Extract<PublicQuestion, { type: 'file' }>;

interface Pending {
  key: string;
  name: string;
  status: 'working' | 'error';
  message?: string;
}

export function FileUpload({
  q,
  files,
  onChange,
  ctx,
}: {
  q: FileQ;
  files: UploadedFileRef[];
  onChange: (files: UploadedFileRef[]) => void;
  ctx: UploadContext;
}) {
  const [pending, setPending] = useState<Pending[]>([]);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  // Najświeższa lista – uploady kończą się asynchronicznie, każdy dopisuje się do aktualnej.
  const filesRef = useRef(files);
  filesRef.current = files;

  const remaining = q.maxFiles - files.length - pending.filter((p) => p.status === 'working').length;
  const allowsImages = q.accept.includes('obrazy');

  const setPendingItem = (key: string, patch: Partial<Pending> | null) =>
    setPending((list) =>
      patch === null ? list.filter((p) => p.key !== key) : list.map((p) => (p.key === key ? { ...p, ...patch } : p)),
    );

  async function handle(selected: FileList | null) {
    if (!selected) return;
    const list = Array.from(selected).slice(0, Math.max(0, remaining));
    if (selected.length > list.length) {
      alert(`Możesz dodać maksymalnie ${q.maxFiles} ${q.maxFiles === 1 ? 'plik' : 'pliki/plików'}.`);
    }
    await Promise.all(list.map(uploadOne));
  }

  async function uploadOne(file: File) {
    const key = `${file.name}-${Math.random()}`;
    setPending((p) => [...p, { key, name: file.name, status: 'working' }]);
    try {
      if (!isAllowed(file, q.accept)) throw new Error(`Ten typ pliku nie jest dozwolony. Dozwolone: ${kindsLabel(q.accept)}.`);
      const blob = await shrinkImage(file);
      if (blob.size > q.maxSizeMB * 1024 * 1024) {
        throw new Error(`Plik jest za duży (${formatSize(blob.size)}). Limit: ${q.maxSizeMB} MB.`);
      }
      const name = blob !== file ? renameToJpeg(file.name) : file.name;
      const ref = await ctx.api.upload({
        worksheetId: ctx.worksheetId,
        submissionId: ctx.submissionId,
        student: ctx.student,
        questionId: q.id,
        name,
        mimeType: blob.type || file.type || 'application/octet-stream',
        dataBase64: await blobToBase64(blob),
      });
      onChange([...filesRef.current, ref]);
      filesRef.current = [...filesRef.current, ref];
      setPendingItem(key, null);
    } catch (e) {
      setPendingItem(key, { status: 'error', message: e instanceof Error ? e.message : 'Nie udało się wysłać pliku.' });
    }
  }

  return (
    <div class="upload">
      <p class="hint">
        Dozwolone: {kindsLabel(q.accept)} · do {q.maxFiles} {q.maxFiles === 1 ? 'pliku' : 'plików'} · maks. {q.maxSizeMB} MB
        każdy
      </p>

      <ul class="file-list">
        {files.map((f) => (
          <li key={f.fileId} class="file ok">
            <span>✓ {f.name}</span>
            <button type="button" class="link" onClick={() => onChange(files.filter((x) => x.fileId !== f.fileId))}>
              usuń
            </button>
          </li>
        ))}
        {pending.map((p) => (
          <li key={p.key} class={`file ${p.status}`}>
            {p.status === 'working' ? (
              <span>
                <span class="spinner" aria-hidden="true" /> Wysyłam {p.name}…
              </span>
            ) : (
              <>
                <span>
                  ✗ {p.name}: {p.message}
                </span>
                <button type="button" class="link" onClick={() => setPendingItem(p.key, null)}>
                  ukryj
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      {remaining > 0 && (
        <div class="upload-buttons">
          {allowsImages && (
            <button type="button" class="big" onClick={() => cameraRef.current?.click()}>
              📷 Zrób zdjęcie
            </button>
          )}
          <button type="button" class="big secondary" onClick={() => pickRef.current?.click()}>
            📎 Wybierz plik
          </button>
        </div>
      )}

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          handle(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={pickRef}
        type="file"
        accept={acceptAttr(q.accept)}
        multiple={q.maxFiles > 1}
        hidden
        onChange={(e) => {
          handle(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />
    </div>
  );
}
