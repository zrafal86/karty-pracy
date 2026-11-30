import { FILE_KIND_EXT as EXTENSIONS, FILE_KIND_MIME, type FileKind } from '@shared/model';

/** Wartość atrybutu `accept` dla <input type="file">. */
export function acceptAttr(kinds: FileKind[]): string {
  return kinds.flatMap((k) => [...FILE_KIND_MIME[k], ...EXTENSIONS[k]]).join(',');
}

export function isAllowed(file: File, kinds: FileKind[]): boolean {
  const name = file.name.toLowerCase();
  return kinds.some(
    (k) => FILE_KIND_MIME[k].includes(file.type) || EXTENSIONS[k].some((ext) => name.endsWith(ext)),
  );
}

export function kindsLabel(kinds: FileKind[]): string {
  const labels: Record<FileKind, string> = { obrazy: 'zdjęcia', pdf: 'PDF', dokumenty: 'dokumenty (Word, tekst)' };
  return kinds.map((k) => labels[k]).join(', ');
}

const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.8;

/**
 * Zmniejsza zdjęcie (dłuższy bok MAX_SIDE, JPEG). Pliki, których przeglądarka nie potrafi
 * zdekodować (np. HEIC poza Safari), oraz GIF-y zwraca bez zmian.
 */
export async function shrinkImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.fillStyle = '#fff'; // przezroczyste PNG -> białe tło w JPEG
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', JPEG_QUALITY));
  return blob && blob.size < file.size ? blob : file;
}

export function renameToJpeg(name: string): string {
  return name.replace(/\.[^.]+$/, '') + '.jpg';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}
