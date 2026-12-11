/** Who joined and who left between two versions of a lineup. Both lists are member ids. */
export function lineupChanges(before: string[], after: string[]) {
  const was = new Set(before);
  const now = new Set(after);
  return {
    added: [...now].filter((id) => !was.has(id)),
    removed: [...was].filter((id) => !now.has(id)),
  };
}

/** The same ids in the same order, each once. */
export function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}
