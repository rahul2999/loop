import type { TextField } from "../types/index.ts";

export const alphabeticalFields: Record<string, TextField | undefined> = {
  Title: "title",
  Artist: "artist",
  Album: "album",
  Genre: "genre",
};

export type LetterStop = { letter: string; index: number };

// Follow the displayed order, including Z–A. Never reorder the queue to build
// the index. Fold accents into their base letter and collect other initials in #.
export function letterStops<T>(
  items: T[],
  label: (item: T) => string,
): LetterStop[] {
  if (items.length < 20) return [];
  const first = new Map<string, number>();
  for (let index = 0; index < items.length; index++) {
    const initial = label(items[index])
      .trimStart()
      .charAt(0)
      .normalize("NFD")
      .toUpperCase()
      .charAt(0);
    const letter = initial >= "A" && initial <= "Z" ? initial : "#";
    if (!first.has(letter)) first.set(letter, index);
    if (first.size === 27) break;
  }
  return first.size < 2
    ? []
    : Array.from(first, ([letter, index]) => ({ letter, index }));
}
