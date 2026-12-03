type ScoredMark = { score: number | string | null; max_score: number | string | null };

/** Each scored mark contributes one percentage, regardless of its maximum. */
export function markAverage(marks: readonly ScoredMark[]) {
  let total = 0;
  let count = 0;
  for (const mark of marks) {
    const max = Number(mark.max_score);
    const score = Number(mark.score);
    if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(score)) continue;
    total += (score / max) * 100;
    count += 1;
  }
  return { total, count, max: count * 100, pct: count > 0 ? total / count : 0 };
}

export function markAveragesBy<T extends ScoredMark>(marks: readonly T[], key: (mark: T) => string) {
  const groups = new Map<string, T[]>();
  for (const mark of marks) {
    const id = key(mark);
    const group = groups.get(id) ?? [];
    group.push(mark);
    groups.set(id, group);
  }
  return new Map([...groups].map(([id, group]) => [id, markAverage(group)]));
}