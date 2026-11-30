import { describe, expect, it } from 'vitest';
import { isScriptOutdated } from './script';

describe('isScriptOutdated', () => {
  it('ostrzega, gdy skrót się różni albo stary skrypt go nie zwraca', () => {
    expect(isScriptOutdated('abc', 'abc')).toBe(false);
    expect(isScriptOutdated('abc', 'def')).toBe(true);
    expect(isScriptOutdated(undefined, 'def')).toBe(true);
  });

  it('nie ostrzega w trybie deweloperskim (nieznany skrót edytora)', () => {
    expect(isScriptOutdated(undefined, 'dev')).toBe(false);
  });
});
