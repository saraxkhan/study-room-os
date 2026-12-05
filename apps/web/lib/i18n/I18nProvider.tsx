'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { translate, type SupportedLocale } from './messages';

type I18nCtx = {
  locale: SupportedLocale;
  setLocale: (next: SupportedLocale) => void;
  t: (key: string, fallback?: string) => string;
};

const Ctx = createContext<I18nCtx>({
  locale: 'en',
  setLocale: () => {},
  t: (key, fallback) => fallback ?? key,
});

export function I18nProvider({
  initialLocale = 'en',
  children,
}: {
  initialLocale?: SupportedLocale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<SupportedLocale>(initialLocale);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('sro-locale');
      if (saved === 'en' || saved === 'hi') {
        setLocaleState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      // ignore
    }
  }, []);

  const setLocale = useCallback((next: SupportedLocale) => {
    setLocaleState(next);
    document.documentElement.lang = next;
    try {
      localStorage.setItem('sro-locale', next);
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => translate(locale, key, fallback),
    [locale],
  );

  return <Ctx.Provider value={{ locale, setLocale, t }}>{children}</Ctx.Provider>;
}

export function useT() {
  return useContext(Ctx);
}
