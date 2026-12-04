'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export function SheetContent({
  side = 'right',
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  side?: 'left' | 'right' | 'bottom';
}) {
  const posClass =
    side === 'left'
      ? 'inset-y-0 left-0 h-full w-80 max-w-[85vw] border-r'
      : side === 'bottom'
        ? 'inset-x-0 bottom-0 max-h-[85dvh] w-full rounded-t-2xl border-t'
        : 'inset-y-0 right-0 h-full w-80 max-w-[85vw] border-l';

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
      <DialogPrimitive.Content
        className={cn(
          'bg-surface fixed z-50 flex flex-col p-4 shadow-2xl outline-none',
          posClass,
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          className="text-muted hover:bg-surface-2 hover:text-fg absolute right-3 top-3 rounded-md p-2 transition-colors"
          aria-label="Close panel"
        >
          <X className="size-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
