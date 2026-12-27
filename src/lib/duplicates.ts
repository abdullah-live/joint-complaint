const normalise = (value: string) =>
  value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]/gu, '');

/** Ids of entries that share name and address. A hint for the organiser; nothing is blocked. */
export function findDuplicates(entries: { id: string; name: string; unit: string }[]): Set<string> {
  const groups = new Map<string, string[]>();
  for (const { id, name, unit } of entries) {
    const key = `${normalise(name)}|${normalise(unit)}`;
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  return new Set([...groups.values()].filter((ids) => ids.length > 1).flat());
}
