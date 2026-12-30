const NAME_COLLATOR = new Intl.Collator("nb", { sensitivity: "base" });

/** Alphabetical order with Norwegian rules (Æ, Ø, Å last). */
export function compareNames(left: string, right: string): number {
  return NAME_COLLATOR.compare(left.trim(), right.trim());
}

/**
 * Returns a copy sorted alphabetically. Pass the name the user sees, so that
 * the list looks sorted on screen.
 */
export function sortByName<T>(
  items: readonly T[],
  getName: (item: T) => string,
): T[] {
  return [...items].sort((left, right) =>
    compareNames(getName(left), getName(right)),
  );
}
