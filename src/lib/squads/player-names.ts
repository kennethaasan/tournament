/**
 * Key for finding the same player in two lists. Ignores case, accents,
 * punctuation and word order, so "HANSEN, André" equals "Andre Hansen".
 */
export function playerNameKey(name: string): string {
  return playerNameWords(name).sort().join(" ");
}

export function playerNameWords(name: string): string[] {
  return name
    .toLocaleLowerCase("nb")
    .replaceAll("æ", "ae")
    .replaceAll("ø", "o")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
