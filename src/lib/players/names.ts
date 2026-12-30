/**
 * First and last name with the nickname added, for lists where a player is
 * looked up by the name on a team sheet: `Kristoffer Eksempel («Kris»)`.
 */
export function formatPlayerName(
  fullName: string,
  nickname: string | null | undefined,
): string {
  const name = fullName.trim();
  const addition = nickname?.trim();
  if (!addition) {
    return name;
  }
  if (!name) {
    return addition;
  }

  // A nickname that repeats the first name or the whole name adds nothing.
  const isRepeated = `${name} `
    .toLocaleLowerCase("nb")
    .startsWith(`${addition} `.toLocaleLowerCase("nb"));
  return isRepeated ? name : `${name} («${addition}»)`;
}

export function getFullName(person: {
  firstName: string;
  lastName: string;
}): string {
  return `${person.firstName.trim()} ${person.lastName.trim()}`.trim();
}
