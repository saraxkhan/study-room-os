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
  const [report, setReport] = useState<{ status: string; summary_markdown?: string; error?: string } | null>(null);

  useEffect(() => {
    if (!open || !sessionId) return;
    
    let active = true;
    const supabase = createClient();

    const fetchReport = async () => {
      const { data } = await supabase
        .from('session_reports')
        .select('status, summary_markdown, error')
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
          if (active) setReport(payload.new as any);
        }
      )
      .subscribe();

    return () => {
      active = false;
      void channel.unsubscribe();
    };
  }, [open, sessionId]);

  const handleDownload = () => {
    if (!report?.summary_markdown) return;
    const blob = new Blob([report.summary_markdown], { type: 'text/markdown' });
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
            <div className="prose prose-sm prose-invert max-w-none">
              {/* Note: We would ideally use react-markdown here, but plain <pre> or a simple wrapper works for the prototype */}
              <pre className="whitespace-pre-wrap font-sans text-sm text-fg">
                {report.summary_markdown}
              </pre>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
