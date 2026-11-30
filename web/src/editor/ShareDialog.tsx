import { useEffect, useRef, useState } from 'preact/hooks';
import QRCode from 'qrcode';

export function ShareDialog({ title, link, onClose }: { title: string; link: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [qr, setQr] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
    QRCode.toDataURL(link, { margin: 1, width: 360, errorCorrectionLevel: 'M' }).then(setQr, () => setQr(''));
  }, [link]);

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const fullscreen = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.title = title;
    const img = w.document.createElement('img');
    img.src = qr;
    img.alt = 'Kod QR';
    img.style.cssText = 'height:80vh;image-rendering:pixelated';
    const h = w.document.createElement('h1');
    h.textContent = title;
    h.style.cssText = 'font-family:system-ui;margin:0 0 2vh';
    w.document.body.style.cssText = 'margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#fff';
    w.document.body.append(h, img);
  };

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div class="stack">
        <h2>Link dla uczniów</h2>
        <p class="hint">{title}</p>
        <div class="share-box">
          {qr ? <img src={qr} alt="Kod QR z linkiem do karty" /> : <span class="spinner big" />}
          <div class="stack">
            <input type="text" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
            <div class="row">
              <button type="button" class="primary" onClick={copy}>
                {copied ? '✓ Skopiowano' : 'Kopiuj link'}
              </button>
              <a class="btn" href={link} target="_blank" rel="noopener">
                Otwórz jak uczeń
              </a>
              {qr && (
                <button type="button" onClick={fullscreen}>
                  QR na rzutnik
                </button>
              )}
            </div>
            <p class="hint">
              Wyślij link przez dziennik elektroniczny albo komunikator. Możesz też wyświetlić kod QR, żeby uczniowie
              zeskanowali go telefonem.
            </p>
          </div>
        </div>
        <div class="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" onClick={() => ref.current?.close()}>
            Zamknij
          </button>
        </div>
      </div>
    </dialog>
  );
}
