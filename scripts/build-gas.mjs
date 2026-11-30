// Buduje backend Apps Script:
//  - apps-script/Shared.js     – wspólna logika (ocenianie itd.) jako globalny `Shared` (dla clasp)
//  - web/public/apps-script.js – WSZYSTKO w jednym pliku do wklejenia w edytorze Apps Script
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
export const GAS_SOURCES = ['Code.js', 'Setup.js', 'Storage.js', 'Submission.js', 'Daily.js'];

export async function buildShared() {
  const result = await build({
    entryPoints: [resolve(root, 'shared/gas.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'Shared',
    target: 'es2019',
    write: false,
    charset: 'utf8',
    legalComments: 'none',
  });
  // `var Shared = ...` – widoczne globalnie we wszystkich plikach projektu Apps Script.
  return result.outputFiles[0].text;
}

export async function buildGasBundle() {
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  const shared = await buildShared();
  const parts = GAS_SOURCES.map((f) => `// ===== ${f} =====\n` + readFileSync(resolve(root, 'apps-script', f), 'utf8'));
  const bundle = [
    `// Karty pracy – backend Google Apps Script, wersja ${pkg.version}`,
    `// Wklej całość do pliku Kod.gs w edytorze Apps Script (zastąp jego zawartość).`,
    `// Następnie uruchom funkcję "setup" i wdróż jako aplikację internetową.`,
    '',
    ...parts,
    '// ===== Shared (wygenerowane) =====',
    shared,
  ]
    .join('\n')
    .replace(/var APP_VERSION = '[^']*';/, `var APP_VERSION = '${pkg.version}';`);
  // Skrót treści skryptu – edytor porównuje go z tym, co zwraca wdrożony backend,
  // i ostrzega, gdy nauczyciel ma starą wersję (nie trzeba pamiętać o podbijaniu numeru wersji).
  const buildId = createHash('sha256').update(bundle).digest('hex').slice(0, 10);
  return { shared, bundle: bundle.replace(/var APP_BUILD = '[^']*';/, `var APP_BUILD = '${buildId}';`), buildId };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { shared, bundle } = await buildGasBundle();
  writeFileSync(resolve(root, 'apps-script/Shared.js'), `// Wygenerowane przez scripts/build-gas.mjs – nie edytuj ręcznie.\n${shared}`);
  mkdirSync(resolve(root, 'web/public'), { recursive: true });
  writeFileSync(resolve(root, 'web/public/apps-script.js'), bundle);
  console.log(`apps-script: ${(bundle.length / 1024).toFixed(1)} KB -> web/public/apps-script.js`);
}
