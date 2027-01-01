/** Labels the organizer puts on mail (`Email.customLabels`), and the sidebar tab that shows one. */
const PREFIX = "label:";

export const labelTab = (label: string) => PREFIX + label;
export const labelOfTab = (tab: string) => (tab.startsWith(PREFIX) ? tab.slice(PREFIX.length) : null);

type Row = { threadId: string; customLabels: string[] };

/** Every label with the number of conversations that carry it, A to Z. */
export function countLabels(rows: Row[]): { name: string; count: number }[] {
  const threads = new Map<string, Set<string>>();
  for (const row of rows)
    for (const label of row.customLabels) {
      if (!threads.has(label)) threads.set(label, new Set());
      threads.get(label)!.add(row.threadId);
    }
  return [...threads]
    .map(([name, ids]) => ({ name, count: ids.size }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** The labels on each conversation, from any of its messages, without repeats. */
export function labelsByThread(rows: Row[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const row of rows) out.set(row.threadId, [...new Set([...(out.get(row.threadId) ?? []), ...row.customLabels])]);
  return out;
}

/** Messages grouped by the exact set of labels they need, so each set is sent once. */
export function groupByLabelSet(rows: { id: string; labels: string[] }[]): { ids: string[]; labels: string[] }[] {
  const groups = new Map<string, { ids: string[]; labels: string[] }>();
  for (const row of rows) {
    const labels = [...new Set(row.labels)].sort();
    if (!labels.length) continue;
    const key = JSON.stringify(labels);
    if (!groups.has(key)) groups.set(key, { ids: [], labels });
    groups.get(key)!.ids.push(row.id);
  }
  return [...groups.values()];
}
