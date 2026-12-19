// Six-digit hex colors are validated at the timeline boundary.
export function parseRgb(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}
