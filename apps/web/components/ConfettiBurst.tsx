'use client';

import { useEffect, useState } from 'react';

const PARTICLES = [
  { x: 10, color: '#6366f1', delay: 0 },
  { x: 22, color: '#22c55e', delay: 80 },
  { x: 35, color: '#22d3ee', delay: 40 },
  { x: 48, color: '#f59e0b', delay: 120 },
  { x: 60, color: '#f43f5e', delay: 60 },
  { x: 74, color: '#6366f1', delay: 100 },
  { x: 86, color: '#10b981', delay: 20 },
  { x: 92, color: '#f59e0b', delay: 140 },
];

export function ConfettiBurst({ active }: { active: boolean }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setVisible(true);
    const id = window.setTimeout(() => setVisible(false), 2600);
    return () => window.clearTimeout(id);
  }, [active]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-40 overflow-hidden"
    >
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="absolute top-0 size-2 rounded-full opacity-85"
          style={{
            insetInlineStart: `${p.x}%`,
            backgroundColor: p.color,
            animation: `fade-up 1.8s ease-out ${p.delay}ms reverse forwards`,
            transform: `translateY(${40 + (idx % 3) * 28}px)`,
          }}
        />
      ))}
    </div>
  );
}
