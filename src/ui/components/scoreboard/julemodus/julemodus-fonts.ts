import { Fredoka, Mountains_of_Christmas } from "next/font/google";

// Fredoka is round and jolly, and its width axis makes room for long team names
// in letters that are still big enough to read from across a sports hall.
const text = Fredoka({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--xmas-font-text",
  preload: false,
});

const display = Mountains_of_Christmas({
  subsets: ["latin"],
  weight: "700",
  variable: "--xmas-font-display",
  preload: false,
});

export const JULEMODUS_FONT_CLASS = `${text.variable} ${display.variable}`;
