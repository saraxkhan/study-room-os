import { cn, initials } from '@/lib/utils';

export function Avatar({
  name,
  color,
  src,
  size = 32,
  speaking,
  className,
}: {
  name: string;
  color: string;
  src?: string | null;
  size?: number;
  speaking?: boolean;
  className?: string;
}) {
  return (
    <span
      title={name}
      className={cn(
        'ring-bg relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold text-[#0a0a0f] ring-2',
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
