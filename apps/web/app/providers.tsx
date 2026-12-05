'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { I18nProvider } from '@/lib/i18n/I18nProvider';
import { PwaManager } from '@/components/pwa/PwaManager';

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <I18nProvider>
        <TooltipProvider>
          {children}
          <PwaManager />
          <Toaster
            theme="dark"
            position="bottom-right"
            toastOptions={{
              style: {
                background: 'var(--elevated)',
                border: '1px solid var(--border-strong)',
                color: 'var(--fg)',
              },
            }}
          />
        </TooltipProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
