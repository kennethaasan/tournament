import { useEffect, useState } from "react";

export const JULEMODUS_HEADLINE = "Nissene har tatt over tavla!";

// No brand names.
// Shown on a public screen with families watching: keep them kind, about nobody
// in particular, and nothing that can be mistaken for a real announcement.
export const JULEMODUS_ONE_LINERS = [
  JULEMODUS_HEADLINE,
  "VAR = Veldig Artig Reinsdyr",
  "Sleden er senka. Forventningene er ikke.",
  "Nissen dømmer. Han har allerede sjekket lista to ganger.",
  "Det heter ikke for mye glitter. Det heter taktikk.",
  "Skorsteinen er sjekket i VAR: Nissen var ikke offside.",
  "Reinsdyret har ikke rød nese. Det er tåkelys.",
  "Pepperkaker er også restitusjon.",
  "Formasjonen i dag: 4-4-grøt.",
  "Her er det mer lys enn på et helt byggevarehus.",
  "Nissen varmer opp. Han er klar til neste desember.",
  "Hjørneflagget er pynta. Det er tverrliggeren også.",
  "VAR-bussen går på pepperkaker og startkabler.",
  "Ingen jul uten tøfler og tennissokker.",
  "Tunnel på snømannen! Han står der ennå.",
  "Gult kort for tyvstart på marsipangrisen.",
  "Spoiler på sleden gir bedre veigrep på taket.",
  "Kunstsnø, plastgran og ekte stemning.",
] as const;

export const JULEMODUS_JOKE_INTERVAL_MS = 12_000;

export function useRotatingJoke(): string {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(
      () => setIndex((current) => (current + 1) % JULEMODUS_ONE_LINERS.length),
      JULEMODUS_JOKE_INTERVAL_MS,
    );
    return () => clearInterval(interval);
  }, []);

  return JULEMODUS_ONE_LINERS[index] ?? JULEMODUS_ONE_LINERS[0];
}
