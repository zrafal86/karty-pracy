/** Polska odmiana: plural(5, 'pytanie', 'pytania', 'pytań') -> 'pytań'. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  if ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) return few;
  return many;
}

export const PREVIEW_KEY = 'kp:preview';
