"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import * as React from "react";
import { Button } from "@/ui/components/button";

const THEME_LABELS: Record<string, string> = {
  light: "Lys",
  dark: "Mørk",
  system: "System",
};

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <Button variant="ghost" size="icon" disabled aria-label="Laster tema">
        <Sun className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" />
      </Button>
    );
  }

  const cycleTheme = () => {
    if (theme === "light") setTheme("dark");
    else if (theme === "dark") setTheme("system");
    else setTheme("light");
  };

  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Laptop;
  const currentLabel = THEME_LABELS[theme ?? "system"] ?? "System";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={cycleTheme}
      title={`Fargetema: ${currentLabel}`}
      aria-label={`Bytt fargetema (nå: ${currentLabel})`}
    >
      <Icon
        className="h-[1.15rem] w-[1.15rem] transition-transform duration-150"
        aria-hidden="true"
      />
    </Button>
  );
}
