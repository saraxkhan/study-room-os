import { cn, initials } from '@/lib/utils';
import type { AvatarFrame } from '@/lib/supabase/types';

const FRAME_CLASSES: Record<AvatarFrame, string> = {
  none: 'ring-bg ring-2',
  aurora: 'ring-2 ring-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.5)]',
  gold: 'ring-2 ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.5)]',
  emerald: 'ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.5)]',
};

export function Avatar({
  name,
  color,
  src,
  size = 32,
  speaking,
  frame = 'none',
  className,
}: {
  name: string;
  color: string;
  src?: string | null;
  size?: number;
  speaking?: boolean;
  frame?: AvatarFrame;
  className?: string;
}) {
  return (
    <span
      title={name}
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold text-[#0a0a0f]',
        FRAME_CLASSES[frame] ?? FRAME_CLASSES.none,
        speaking && 'animate-pulse-ring',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.38),
        background: src
          ? undefined
          : `linear-gradient(135deg, ${color}, color-mix(in oklab, ${color} 55%, white))`,
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
