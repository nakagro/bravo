import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { getAppEnvironment } from '@/utils/environment';
import { SEASONAL_STORAGE_KEY, resolveSeason, type SeasonId } from '@/lib/seasonal';

function readSeasonalSetting(): string | null {
  try {
    return localStorage.getItem(SEASONAL_STORAGE_KEY);
  } catch {
    return null;
  }
}

type ThemeContextType = {
  darkMode: boolean;
  toggleDarkMode: () => void;
  seasonalOn: boolean;
  setSeasonalOn: (on: boolean) => void;
  season: SeasonId | null;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Check if user has previously set a preference
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('theme');
      // Check for saved theme or system preference
      return savedTheme === 'dark' || 
        (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });

  // Helper function to update theme-color meta tag
  const updateThemeColor = (color: string) => {
    // Remove all existing theme-color meta tags
    const existingMetas = document.querySelectorAll('meta[name="theme-color"]');
    console.log(`[Theme] Removing ${existingMetas.length} existing theme-color meta tags`);
    existingMetas.forEach(meta => meta.remove());
    
    // Create a single new theme-color meta tag without media query
    const metaThemeColor = document.createElement('meta');
    metaThemeColor.setAttribute('name', 'theme-color');
    metaThemeColor.setAttribute('content', color);
    document.head.appendChild(metaThemeColor);
    console.log(`[Theme] Set theme-color to: ${color}`);
  };

  useEffect(() => {
    // Update class on document element
    if (darkMode) {
      document.documentElement.classList.add('dark');
      // Set color-scheme CSS property for iOS Safari
      document.documentElement.style.colorScheme = 'dark';
      localStorage.setItem('theme', 'dark');
      // Update theme-color meta tag for iOS status bar (matches header bg-gray-800)
      updateThemeColor('#1f2937');
    } else {
      document.documentElement.classList.remove('dark');
      // Set color-scheme CSS property for iOS Safari
      document.documentElement.style.colorScheme = 'light';
      localStorage.setItem('theme', 'light');
      // Update theme-color meta tag for iOS status bar
      updateThemeColor('#ffffff');
    }
  }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
  };

  // Seasonal touches (e.g. a Santa hat in December), on unless switched off on this device.
  const [seasonalOn, setSeasonalOnState] = useState(() => readSeasonalSetting() !== 'off');
  const [season] = useState<SeasonId | null>(() =>
    typeof window === 'undefined'
      ? null
      : resolveSeason({
          date: new Date(),
          stored: null,
          search: window.location.search,
          production: getAppEnvironment() === 'production',
        }),
  );
  const setSeasonalOn = useCallback((on: boolean) => {
    try {
      if (on) localStorage.removeItem(SEASONAL_STORAGE_KEY);
      else localStorage.setItem(SEASONAL_STORAGE_KEY, 'off');
    } catch {
      // Private mode: the choice lasts until the page reloads.
    }
    setSeasonalOnState(on);
  }, []);

  return (
    <ThemeContext.Provider
      value={{ darkMode, toggleDarkMode, seasonalOn, setSeasonalOn, season: seasonalOn ? season : null }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

/** The season whose decorations should show, or null. Safe outside the provider. */
export function useSeason(): SeasonId | null {
  return useContext(ThemeContext)?.season ?? null;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
