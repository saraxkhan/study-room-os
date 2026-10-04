'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { Download } from 'lucide-react';

export function SessionReportModal({
  sessionId,
  open,
  onOpenChange,
}: {
  sessionId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [report, setReport] = useState<{ status: string; summary?: string | null; key_concepts?: unknown; action_items?: unknown; error?: string | null } | null>(null);

  useEffect(() => {
    if (!open || !sessionId) return;
    
    let active = true;
    const supabase = createClient();

    const fetchReport = async () => {
      const { data } = await supabase
        .from('session_reports')
        .select('status, summary, key_concepts, action_items, error')
        .eq('session_id', sessionId)
        .single();
      
      if (active && data) {
        setReport(data);
      }
    };

    void fetchReport();

    // Subscribe to updates for this report
    const channel = supabase
      .channel(`report:${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'session_reports',
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          if (active) setReport(payload.new as { status: string; summary?: string | null; key_concepts?: unknown; action_items?: unknown; error?: string | null });
        }
      )
      .subscribe();

    return () => {
      active = false;
      void channel.unsubscribe();
    };
  }, [open, sessionId]);

  const handleDownload = () => {
    if (!report?.summary) return;
    const blob = new Blob([report.summary], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `session-report-${sessionId}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader className="shrink-0 flex flex-row items-center justify-between">
          <DialogTitle>AI Session Report</DialogTitle>
          {report?.status === 'completed' && (
            <Button variant="ghost" size="sm" onClick={handleDownload} className="-mr-4">
              <Download className="mr-2 size-4" /> Download Markdown
            </Button>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pt-4">
          {!report || report.status === 'pending' ? (
            <div className="flex h-32 flex-col items-center justify-center gap-4 text-muted">
              <div className="size-6 animate-spin rounded-full border-2 border-accent border-r-transparent" />
              <span>Generating AI summary...</span>
            </div>
          ) : report.status === 'failed' ? (
            <div className="flex h-32 flex-col items-center justify-center gap-2 text-warn">
              <span>Failed to generate report.</span>
              <span className="text-xs">{report.error}</span>
            </div>
          ) : (
            <div className="prose prose-sm prose-invert max-w-none space-y-6">
              <div>
                <h3 className="text-lg font-medium text-fg">Summary</h3>
                <p className="text-muted text-sm">{report.summary}</p>
              </div>

              {Array.isArray(report.key_concepts) && report.key_concepts.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium text-fg mb-2">Key Concepts</h3>
                  <ul className="space-y-2">
                    {(report.key_concepts as Array<{name: string, definition: string}>).map((concept, i: number) => (
                      <li key={i} className="text-sm">
                        <strong className="text-accent">{concept.name}:</strong> <span className="text-muted">{concept.definition}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(report.action_items) && report.action_items.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium text-fg mb-2">Action Items</h3>
                  <ul className="list-disc pl-4 space-y-1">
                    {(report.action_items as Array<{text: string}>).map((item, i: number) => (
                      <li key={i} className="text-sm text-muted">{item.text}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
