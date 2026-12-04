'use client';

import { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { Download, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import type { ActionItem, KeyConcept, ReportStatus } from '@/lib/supabase/types';

type ReportView = {
  status: ReportStatus;
  summary?: string | null;
  key_concepts?: KeyConcept[] | unknown;
  action_items?: ActionItem[] | unknown;
  error?: string | null;
};

export function SessionReportModal({
  sessionId,
  open,
  onOpenChange,
}: {
  sessionId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [report, setReport] = useState<ReportView | null>(null);
  const [retrying, setRetrying] = useState(false);

  const fetchReport = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from('session_reports')
      .select('status, summary, key_concepts, action_items, error')
      .eq('session_id', sessionId)
      .maybeSingle();

    if (data) {
      setReport(data as ReportView);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!open || !sessionId) return;

    let active = true;
    const supabase = createClient();

    void (async () => {
      const { data } = await supabase
        .from('session_reports')
        .select('status, summary, key_concepts, action_items, error')
        .eq('session_id', sessionId)
        .maybeSingle();
      if (active && data) {
        setReport(data as ReportView);
      }
    })();

    const channel = supabase
      .channel(`report:${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'session_reports',
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          if (active && payload.new) {
            setReport(payload.new as ReportView);
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void channel.unsubscribe();
    };
  }, [open, sessionId]);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to retry report generation');
      } else if (json.report) {
        setReport(json.report as ReportView);
        toast.success('Report generated');
      }
      await fetchReport();
    } catch {
      toast.error('Network error while retrying report');
    } finally {
      setRetrying(false);
    }
  };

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

  const isGenerating = !report || report.status === 'pending' || report.status === 'processing';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col overflow-hidden">
        <DialogHeader className="flex shrink-0 flex-row items-center justify-between">
          <DialogTitle>AI Session Report</DialogTitle>
          {report?.status === 'ready' && report.summary && (
            <Button variant="ghost" size="sm" onClick={handleDownload} className="mr-6">
              <Download className="mr-2 size-4" /> Download Markdown
            </Button>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pt-4">
          {isGenerating ? (
            <div className="text-muted flex h-32 flex-col items-center justify-center gap-4">
              <div className="border-accent size-6 animate-spin rounded-full border-2 border-r-transparent" />
              <span>Generating AI summary...</span>
            </div>
          ) : report.status === 'failed' ? (
            <div className="flex h-40 flex-col items-center justify-center gap-3 text-center">
              <span className="text-warn text-sm font-medium">Failed to generate report.</span>
              {report.error && <span className="text-muted max-w-md text-xs">{report.error}</span>}
              <Button variant="outline" size="sm" onClick={handleRetry} disabled={retrying}>
                <RotateCw className="mr-2 size-3.5" />
                {retrying ? 'Retrying...' : 'Retry Generation'}
              </Button>
            </div>
          ) : (
            <div className="prose prose-sm prose-invert max-w-none space-y-6">
              <div>
                <h3 className="text-fg text-lg font-medium">Summary</h3>
                <p className="text-muted text-sm">{report.summary}</p>
              </div>

              {Array.isArray(report.key_concepts) && report.key_concepts.length > 0 && (
                <div>
                  <h3 className="text-fg mb-2 text-lg font-medium">Key Concepts</h3>
                  <ul className="space-y-2">
                    {(report.key_concepts as KeyConcept[]).map((concept, i: number) => (
                      <li key={i} className="text-sm">
                        <strong className="text-accent">{concept.name}:</strong>{' '}
                        <span className="text-muted">{concept.definition}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(report.action_items) && report.action_items.length > 0 && (
                <div>
                  <h3 className="text-fg mb-2 text-lg font-medium">Action Items</h3>
                  <ul className="list-disc space-y-1 pl-4">
                    {(report.action_items as ActionItem[]).map((item, i: number) => (
                      <li key={i} className="text-muted text-sm">
                        {item.text}
                      </li>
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
