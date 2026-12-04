"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

export type Theme = "system" | "paper" | "obsidian" | "light" | "dark";

export type ResolvedTheme = "paper" | "obsidian";

export interface ThemeOption {
  id: ResolvedTheme;
  label: string;
  category: "light" | "dark";
  description: string;
  previewBg: string;
  previewCard: string;
  previewAccent: string;
  previewBorder: string;
}

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  isSystem: boolean;
  setTheme: (theme: Theme) => void;
  availableThemes: ThemeOption[];
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = "mosaic-theme";

export const AVAILABLE_THEMES: ThemeOption[] = [
  {
    id: "paper",
    label: "Daylight",
    category: "light",
    description: "Warm paper & crisp indigo",
    previewBg: "#f7f6f2",
    previewCard: "#ffffff",
    previewAccent: "#4f46e5",
    previewBorder: "#cfc8ba",
  },
  {
    id: "obsidian",
    label: "Obsidian",
    category: "dark",
    description: "Studio charcoal & luminous iris",
    previewBg: "#0d0e12",
    previewCard: "#15171e",
    previewAccent: "#6366f1",
    previewBorder: "rgba(255, 255, 255, 0.18)",
  },
];

function getSystemPreference(): "dark" | "light" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function migrateLegacyTheme(raw: string | null): Theme | null {
  if (!raw) return null;
  if (raw === "system" || raw === "paper" || raw === "obsidian") {
    return raw;
  }
  if (raw === "light" || raw === "rose") return "paper";
  if (
    raw === "dark" ||
    raw === "twilight" ||
    raw === "midnight" ||
    raw === "forest" ||
    raw === "espresso" ||
    raw === "marigold"
  ) {
    return "obsidian";
  }
  return null;
}

function normalizeTheme(rawTheme: Theme, systemPref: "dark" | "light"): ResolvedTheme {
  if (rawTheme === "system") {
    return systemPref === "dark" ? "obsidian" : "paper";
  }
  if (rawTheme === "dark") return "obsidian";
  if (rawTheme === "light") return "paper";
  return rawTheme;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system");
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("paper");
  const [mounted, setMounted] = useState(false);

  // Initialize from storage or system
  useEffect(() => {
    try {
      const migrated = migrateLegacyTheme(localStorage.getItem(THEME_STORAGE_KEY));
      if (migrated) {
        setThemeState(migrated);
      }
    } catch {
      // LocalStorage unavailable
    }
    setMounted(true);
  }, []);

  // Update resolvedTheme and document attributes whenever theme changes
  useEffect(() => {
    if (!mounted && typeof window === "undefined") return;

    const sys = getSystemPreference();
    const target = normalizeTheme(theme, sys);

    setResolvedTheme(target);
    const root = document.documentElement;
    root.setAttribute("data-theme", target);

    const isLight = target === "paper";
    root.style.colorScheme = isLight ? "light" : "dark";
  }, [theme, mounted]);

  // Listen to system dark mode changes when in "system" mode
  useEffect(() => {
    if (typeof window === "undefined") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      if (theme === "system") {
        const sys = mediaQuery.matches ? "dark" : "light";
        const target = normalizeTheme("system", sys);
        setResolvedTheme(target);
        document.documentElement.setAttribute("data-theme", target);
        document.documentElement.style.colorScheme =
          target === "paper" ? "light" : "dark";
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme]);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, newTheme);
    } catch {
      // Ignore storage write failure
    }
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        isSystem: theme === "system",
        setTheme,
        availableThemes: AVAILABLE_THEMES,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
