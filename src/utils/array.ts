// For indices guaranteed by the algorithm (e.g. parallel geometry arrays).
// Optional UI selections should instead handle a missing element directly.
export function itemAt<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new RangeError(`Missing item at index ${index} (length ${items.length})`);
  return item;
}
