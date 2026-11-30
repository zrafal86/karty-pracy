// Kod backendu (Apps Script) serwowany obok edytora i sprawdzanie, czy wdrożona wersja jest aktualna.

declare const __GAS_BUILD__: string | undefined;

/** Skrót skryptu zbudowanego razem z tą wersją edytora ('dev', gdy nieznany). */
export const GAS_BUILD: string = typeof __GAS_BUILD__ === 'string' ? __GAS_BUILD__ : 'dev';

/** Czy wdrożony skrypt (o podanym skrócie) jest starszy/inny niż ten, który serwuje edytor. */
export function isScriptOutdated(deployedBuild: string | undefined, expected: string = GAS_BUILD): boolean {
  if (expected === 'dev') return false;
  return deployedBuild !== expected;
}

/** Kopiuje do schowka aktualny kod skryptu (z pominięciem pamięci podręcznej przeglądarki). */
export async function copyScriptCode(): Promise<void> {
  const res = await fetch('./apps-script.js', { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  await navigator.clipboard.writeText(await res.text());
}
