import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] text-sm font-medium transition-all duration-150 select-none disabled:pointer-events-none disabled:opacity-45 active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-accent text-white shadow-[0_1px_0_0_rgb(255_255_255/0.18)_inset,0_8px_24px_-8px_rgb(99_102_241/0.7)] hover:bg-accent-hover hover:shadow-[0_1px_0_0_rgb(255_255_255/0.2)_inset,0_10px_30px_-8px_rgb(99_102_241/0.9)]',
        secondary:
          'bg-surface-2 text-fg border border-border hover:border-border-strong hover:bg-elevated',
        ghost: 'text-muted hover:text-fg hover:bg-surface-2',
        outline: 'border border-border-strong text-fg hover:bg-surface-2',
        danger: 'bg-danger-soft text-danger border border-danger/30 hover:bg-danger/20',
        cyan: 'bg-cyan-soft text-cyan border border-cyan/30 hover:bg-cyan/20',
      },
      size: {
        sm: 'h-8 px-3 text-[13px]',
        md: 'h-10 px-4',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'size-9',
        'icon-sm': 'size-8',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
    );
  },
);
Button.displayName = 'Button';
