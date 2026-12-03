"use client";

import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

const ThemeContext = createContext({
  theme: "system",
  setTheme: () => {},
  resolvedTheme: "light",
  mounted: false,
});

/**
 * Native React 19 / Next.js 16 ThemeProvider.
 * Replaces next-themes to completely eliminate the React 19 client-side <script> tag warning/error.
 * Handles 'light', 'dark', and 'system' themes, persisting selection to localStorage and
 * toggling the 'dark' CSS class on document.documentElement.
 */
export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "theme",
  attribute = "class",
}) {
  const [theme, setThemeState] = useState(defaultTheme);
  const [resolvedTheme, setResolvedTheme] = useState("light");
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) {
          setThemeState(stored);
        }
      } catch {
        // ignore localStorage disabled in restricted browser environments
      }
    });
  }, [storageKey]);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = (currentTheme) => {
      let resolved = currentTheme;
      if (currentTheme === "system") {
        resolved = mediaQuery.matches ? "dark" : "light";
      }

      setResolvedTheme(resolved);

      if (attribute === "class") {
        root.classList.remove("light", "dark");
        root.classList.add(resolved);
      } else {
        root.setAttribute(attribute, resolved);
      }
    };

    applyTheme(theme);

    const handleSystemChange = () => {
      if (theme === "system") {
        applyTheme("system");
      }
    };

    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, [theme, attribute]);

  const setTheme = (newTheme) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem(storageKey, newTheme);
      const root = document.documentElement;
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const resolved = newTheme === "system" ? (mediaQuery.matches ? "dark" : "light") : newTheme;
      setResolvedTheme(resolved);
      if (attribute === "class") {
        root.classList.remove("light", "dark");
        root.classList.add(resolved);
      } else {
        root.setAttribute(attribute, resolved);
      }
    } catch {
      // ignore
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme, mounted }}>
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

export default ThemeProvider;
