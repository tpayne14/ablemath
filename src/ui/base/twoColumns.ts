/** The groups in two columns, each in the order given, so that the taller one is as short as it can be. */
export function twoColumns<G extends { readonly options: readonly unknown[] }>(groups: readonly G[]): readonly G[][] {
  const height = (column: readonly G[]) => column.reduce((rows, g) => rows + 1 + g.options.length, 0);
  let best: [G[], G[]] = [[...groups], []];
  // The first group stays first; every way to share out the rest is tried (there are never more than a few groups).
  for (let way = 1; way < 2 ** Math.max(0, groups.length - 1); way++) {
    const right = groups.filter((_, i) => i > 0 && (way >> (i - 1)) & 1);
    const left = groups.filter((g) => !right.includes(g));
    if (Math.max(height(left), height(right)) < Math.max(height(best[0]), height(best[1]))) best = [left, right];
  }
  return best.filter((column) => column.length);
}
