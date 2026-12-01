"use client";

import { ChevronDown, List } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils/cn";

export type HelpTocItem = {
  id: string;
  label: string;
};

type HelpTocProps = {
  items: HelpTocItem[];
};

export function HelpToc({ items }: HelpTocProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "");

  useEffect(() => {
    if (typeof window === "undefined" || items.length === 0) return;

    const elements = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const firstVisible = visible[0];
        if (firstVisible?.target.id) {
          setActiveId(firstVisible.target.id);
        }
      },
      {
        rootMargin: "-80px 0px -70% 0px",
        threshold: 0,
      },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [items]);

  return (
    <>
      {/* Mobile collapsible TOC */}
      <details className="group rounded-xl border border-border bg-card lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground">
          <span className="inline-flex items-center gap-2">
            <List className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Innholdsfortegnelse</span>
          </span>
          <ChevronDown
            className="h-4 w-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <nav
          aria-label="Innholdsfortegnelse"
          className="border-t border-border px-3 py-2.5"
        >
          <ul className="space-y-0.5">
            {items.map((item, index) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className={cn(
                    "flex items-baseline gap-2 rounded-lg px-2.5 py-1.5 text-sm transition-colors duration-150",
                    activeId === item.id
                      ? "bg-accent font-semibold text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span className="w-5 shrink-0 text-xs text-muted-foreground/70 tabular-nums">
                    {index + 1}.
                  </span>
                  <span>{item.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </details>

      {/* Desktop sticky TOC sidebar */}
      <aside className="hidden lg:block">
        <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pr-2">
          <p className="mb-3 px-2.5 text-xs font-semibold text-muted-foreground">
            På denne siden
          </p>
          <nav
            aria-label="Innholdsfortegnelse"
            className="border-l border-border"
          >
            <ul className="space-y-0.5 pl-2">
              {items.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      aria-current={isActive ? "location" : undefined}
                      className={cn(
                        "block rounded-lg px-2.5 py-1.5 text-sm transition-colors duration-150",
                        isActive
                          ? "bg-accent font-semibold text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {item.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </aside>
    </>
  );
}
