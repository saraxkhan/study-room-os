import Link from 'next/link';
import { cn } from '@/lib/utils';

export function Logo({ className, href = '/' }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        'group inline-flex items-center gap-2.5 font-semibold tracking-tight',
        className,
      )}
      aria-label="Study Room OS home"
    >
      <span className="from-accent to-cyan relative grid size-7 place-items-center rounded-[8px] bg-gradient-to-br shadow-[0_0_20px_-4px_rgb(99_102_241/0.8)] transition-transform group-hover:rotate-6">
        <svg
          viewBox="0 0 24 24"
          className="size-4 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <circle cx="12" cy="13" r="7" />
          <path d="M12 9.5V13l2.5 1.5M9.5 2.5h5" />
        </svg>
      </span>
      <span className="text-[15px]">
        Study Room <span className="text-muted font-mono text-[12px]">OS</span>
      </span>
    </Link>
  );
}
