import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Since 3.7.2 tailwind-merge drops an earlier `leading-*` when a `text-*` size
// follows it. In Tailwind 4 an explicit `leading-*` applies regardless of order,
// so keep it: components set a base line height that callers only resize.
const twMerge = extendTailwindMerge({
  override: { conflictingClassGroups: { "font-size": [] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
