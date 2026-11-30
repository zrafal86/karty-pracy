export const GAS_SOURCES: string[];
export function buildShared(): Promise<string>;
export function buildGasBundle(): Promise<{ shared: string; bundle: string; buildId: string }>;
