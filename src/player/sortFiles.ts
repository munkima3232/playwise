// Natural sort so "E2" comes before "E10", "S01E02" before "S01E10", etc.
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function sortByPath(paths: string[]): string[] {
  return [...paths].sort(naturalCompare);
}
