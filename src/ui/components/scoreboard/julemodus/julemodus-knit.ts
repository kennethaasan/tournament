import type { CSSProperties } from "react";

// The background is a knitted jumper. Each character is one stitch: "#" is
// white, "o" is gold and "." is the yarn behind. Drawn once as SVG tiles, so
// the browser never has to animate or lay out any of it.

const SPECKLE = [
  "............",
  "..#.........",
  "............",
  "............",
  "............",
  "............",
  "............",
  "........#...",
  "............",
  "............",
  "............",
  "............",
];

/** Left half of the eight-petalled star from the mittens of Selbu. */
const STAR_HALF = [
  "............",
  "......#.....",
  "......##...#",
  "......###..#",
  "......####.#",
  "..#####.##.#",
  "...#####.#.#",
  "....#####..#",
  ".....#######",
  "......#####o",
  ".#.......#oo",
  "..#########o",
];

const REINDEER = [
  "......................",
  "............#.#..#....",
  "............#.#.##.#..",
  ".............###.##...",
  "...............##.....",
  "...............###....",
  "...............####o..",
  "..#...........###.....",
  "...#############......",
  "...############.......",
  "...############.......",
  "...###########........",
  "...##.......##........",
  "...##.......##........",
  "..#.#......#.#........",
  "..#.#......#.#........",
  "..#.#......#.#........",
  ".##.##....##.##.......",
  "......................",
];

const FOOTBALL = [
  "...................",
  "......#######......",
  "....##..###..##....",
  "...#.....#.....#...",
  "..#......#......#..",
  "..#......#......#..",
  ".#.....#####.....#.",
  ".#....#######....#.",
  ".###..#######..###.",
  ".####.#######.####.",
  ".###...#####...###.",
  ".#......###......#.",
  ".#.....#...#.....#.",
  "..#...#.....#...#..",
  "..#..#.......#..#..",
  "...###.......###...",
  "....###.....###....",
  "......#######......",
  "...................",
];

const EDGE = ["#...", "##.#", ".###", "..#."];

const mirror = (rows: string[]) =>
  rows.map((row) => row + [...row].reverse().join("").slice(1));

const star = mirror(STAR_HALF);
const STAR = [...star, ...star.slice(0, -1).reverse()];

function beside(...parts: string[][]): string[] {
  const height = Math.max(...parts.map((part) => part.length));
  const padded = parts.map((part) => {
    const blank = ".".repeat(part[0]?.length ?? 0);
    const above = Math.floor((height - part.length) / 2);
    return Array.from({ length: height }, (_, y) => part[y - above] ?? blank);
  });
  return Array.from({ length: height }, (_, y) =>
    padded.map((part) => part[y]).join(""),
  );
}

function border(rows: string[]): string[] {
  const width = rows[0]?.length ?? 0;
  const edge = EDGE.map((row) =>
    row.repeat(Math.ceil(width / row.length)).slice(0, width),
  );
  return [...edge, ...rows, ...[...edge].reverse()];
}

const BAND = border(beside(STAR, REINDEER, STAR, FOOTBALL, ["."]));

/** One stitch is a V, two units wide and high. */
function knit(rows: string[], yarn: string): string {
  const width = rows[0]?.length ?? 0;
  const stitches = (character: string) =>
    rows
      .flatMap((row, y) =>
        [...row].map((stitch, x) =>
          stitch === character ? `M${x * 2} ${y * 2}l1 1 1-1v1l-1 1-1-1z` : "",
        ),
      )
      .join("");
  const all = rows
    .flatMap((row, y) => [...row].map((_, x) => `M${x * 2} ${y * 2}l1 1 1-1`))
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width * 2} ${rows.length * 2}"><path d="M0 0h999v999H0z" fill="${yarn}"/><path d="${stitches("#")}" fill="#fff6e6"/><path d="${stitches("o")}" fill="#ffcf4a"/><path d="${all}" fill="none" stroke="#000" stroke-opacity=".2" stroke-width=".28"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const RED = "#b3132b";

export const JULEMODUS_KNIT_STYLE = {
  "--xmas-knit": knit(SPECKLE, RED),
  "--xmas-knit-band": knit(BAND, RED),
} as CSSProperties;
