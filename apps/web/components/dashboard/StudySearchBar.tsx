'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import type { SearchStudyHit } from '@/lib/supabase/types';

export function StudySearchBar() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchStudyHit[] | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const json = (await res.json()) as { results: SearchStudyHit[] };
      setResults(json.results);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="panel space-y-3 p-4">
      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="text-muted pointer-events-none absolute left-3 top-3 size-4" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value.trim()) setResults(null);
            }}
            placeholder="Search across your notes, session reports, and flashcards..."
            className="pl-9"
            aria-label="Search study content"
          />
        </div>
        <Button type="submit" variant="secondary" disabled={loading || query.trim().length < 2}>
          {loading ? 'Searching...' : 'Search'}
        </Button>
      </form>

      {results && (
        <div className="border-border/50 space-y-2 border-t pt-3">
          {results.length === 0 ? (
            <p className="text-muted text-xs">No matching notes, reports, or flashcards found.</p>
          ) : (
            results.map((hit) => {
              const href =
                hit.kind === 'report'
                  ? `/report/${hit.item_id}`
                  : hit.kind === 'flashcard'
                    ? `/room/${hit.room_id}/deck`
                    : `/room/${hit.room_id}`;
              return (
                <Link
                  key={`${hit.kind}-${hit.item_id}`}
                  href={href}
                  className="border-border/60 bg-surface-2 hover:border-accent/40 block rounded-lg border p-3 text-xs transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-fg font-semibold">{hit.title}</span>
                    <Badge tone="neutral">{hit.kind}</Badge>
                  </div>
                  <p className="text-muted mt-1 line-clamp-2">{hit.snippet}</p>
                </Link>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
