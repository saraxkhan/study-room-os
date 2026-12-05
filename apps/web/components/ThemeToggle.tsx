'use client';

import { useEffect, useState } from 'react';
import { Coffee, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ThemePref } from '@/lib/supabase/types';

const THEMES: ThemePref[] = ['dark', 'light', 'warm'];

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemePref>('dark');

  useEffect(() => {
    const cur = document.documentElement.dataset.theme;
    setTheme(cur === 'light' || cur === 'warm' ? cur : 'dark');
  }, []);

  const toggle = () => {
    const idx = THEMES.indexOf(theme);
    const next = THEMES[(idx + 1) % THEMES.length]!;
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('sro-theme', next);
    } catch {
      /* ignore */
    }
  };

  return (
    <Button
      id="theme-toggle"
      variant="ghost"
      size="icon-sm"
      onClick={toggle}
      aria-label={`Theme: ${theme}. Click to cycle dark, light, warm.`}
      title={`Theme: ${theme}`}
    >
      {theme === 'dark' ? <Moon /> : theme === 'light' ? <Sun /> : <Coffee />}
    </Button>
  );
}
