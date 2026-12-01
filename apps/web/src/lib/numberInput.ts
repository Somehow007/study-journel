export function parseIntegerInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !/^[+-]?\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}
