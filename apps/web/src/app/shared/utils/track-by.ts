/** Shared `trackBy` function for `*ngFor` / `@for` lists of items that have a string `id`. */
export function trackById(_index: number, item: { id: string }): string {
  return item.id;
}
