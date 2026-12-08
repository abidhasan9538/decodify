/**
 * Pure filter for model-written Oracle riddles (no Phaser import, unit-tested).
 * Keeps only short lines that do not give the answer away.
 */
export function cleanRiddles(lines: readonly string[] | null, word: string): string[] | null {
  if (!lines) return null;
  const answer = word.toUpperCase();
  const kept = lines
    .map((line) => line.replace(/^["'\s]+|["'\s]+$/g, ''))
    .filter((line) => line.length > 3 && line.length <= 90)
    .filter((line) => answer.length === 0 || !line.toUpperCase().includes(answer))
    .slice(0, 3);
  return kept.length > 0 ? kept : null;
}
