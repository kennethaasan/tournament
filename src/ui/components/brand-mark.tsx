import type * as React from "react";
import { cn } from "@/lib/utils/cn";

type BrandMarkProps = React.SVGProps<SVGSVGElement>;

/**
 * Architectural Nordic pitch-and-bracket emblem for Turneringsadmin.
 */
export function BrandMark({ className, ...props }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={cn("h-6 w-6 shrink-0", className)}
      {...props}
    >
      <rect
        x="2"
        y="3"
        width="24"
        height="22"
        rx="4"
        stroke="currentColor"
        strokeWidth="2"
      />
      <line
        x1="14"
        y1="3"
        x2="14"
        y2="25"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <circle
        cx="14"
        cy="14"
        r="3.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M2 10H6.5V18H2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M26 10H21.5V18H26"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}
