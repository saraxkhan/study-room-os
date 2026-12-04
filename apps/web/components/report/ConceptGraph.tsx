'use client';

import { useState } from 'react';
import type { KeyConcept } from '@/lib/supabase/types';

export function ConceptGraph({ concepts }: { concepts: KeyConcept[] }) {
  const [selected, setSelected] = useState<string | null>(concepts[0]?.name ?? null);

  if (concepts.length === 0) return null;

  const nodes = concepts.slice(0, 14);
  const cx = 240;
  const cy = 150;
  const rx = 165;
  const ry = 105;

  const posByName = new Map<string, { x: number; y: number; concept: KeyConcept }>();
  nodes.forEach((c, i) => {
    const angle = (i / nodes.length) * Math.PI * 2 - Math.PI / 2;
    posByName.set(c.name.toLowerCase(), {
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
      concept: c,
    });
  });

  const edges: Array<{
    from: { x: number; y: number };
    to: { x: number; y: number };
    key: string;
  }> = [];
  const seen = new Set<string>();

  for (const c of nodes) {
    const from = posByName.get(c.name.toLowerCase());
    if (!from) continue;
    for (const rel of c.related ?? []) {
      const to = posByName.get(rel.toLowerCase());
      if (!to || to.concept.name === c.name) continue;
      const pair = [c.name, to.concept.name].sort().join('::');
      if (seen.has(pair)) continue;
      seen.add(pair);
      edges.push({ from, to, key: pair });
    }
  }

  const activeConcept = nodes.find((c) => c.name === selected) ?? nodes[0] ?? null;

  return (
    <div className="panel space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h3 className="label-mono">Concept Map</h3>
        <span className="text-muted text-xs">Click a node to inspect</span>
      </div>

      <svg
        viewBox="0 0 480 300"
        className="border-border/50 bg-bg/60 w-full rounded-lg border"
        role="img"
        aria-label="Key concepts relationship graph"
      >
        {edges.map((e) => (
          <line
            key={e.key}
            x1={e.from.x}
            y1={e.from.y}
            x2={e.to.x}
            y2={e.to.y}
            stroke="rgba(99, 102, 241, 0.35)"
            strokeWidth={1.5}
          />
        ))}

        {nodes.map((c) => {
          const pos = posByName.get(c.name.toLowerCase());
          if (!pos) return null;
          const isSelected = activeConcept?.name === c.name;
          const short = c.name.length > 16 ? `${c.name.slice(0, 15)}…` : c.name;
          return (
            <g
              key={c.name}
              onClick={() => setSelected(c.name)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setSelected(c.name);
              }}
            >
              <circle
                cx={pos.x}
                cy={pos.y}
                r={isSelected ? 10 : 7}
                fill={isSelected ? '#22d3ee' : '#6366f1'}
                stroke="#0a0a0f"
                strokeWidth={2}
              />
              <text
                x={pos.x}
                y={pos.y + 20}
                textAnchor="middle"
                className="text-fg select-none fill-current text-[10px] font-medium"
              >
                {short}
              </text>
            </g>
          );
        })}
      </svg>

      {activeConcept && (
        <div className="border-border bg-surface-2 rounded-lg border p-3 text-sm">
          <p className="text-accent font-semibold">{activeConcept.name}</p>
          <p className="text-muted mt-1">{activeConcept.definition}</p>
        </div>
      )}
    </div>
  );
}
