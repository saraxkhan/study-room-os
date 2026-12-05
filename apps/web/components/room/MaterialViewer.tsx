'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, FileText, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useYDoc } from '@/lib/yjs/useYDoc';
import { Button } from '@/components/ui/button';
import type { RoomFile } from '@/lib/supabase/types';

type FileItem = RoomFile & { signedUrl: string | null };

export function MaterialViewer({
  roomId,
  currentUserId,
}: {
  roomId: string;
  currentUserId: string;
}) {
  const { doc } = useYDoc(roomId, 'notes');
  const yMaterial = doc.getMap<string | number>('material-sync');

  const [files, setFiles] = useState<FileItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);

  const loadFiles = useCallback(async () => {
    const res = await fetch(`/api/rooms/${roomId}/files`);
    if (!res.ok) return;
    const json = (await res.json()) as { files: FileItem[] };
    setFiles(json.files);
  }, [roomId]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  // Sync shared file selection & page number via Yjs
  useEffect(() => {
    const sync = () => {
      const fid = yMaterial.get('fileId');
      const pg = yMaterial.get('page');
      if (typeof fid === 'string') setSelectedId(fid);
      if (typeof pg === 'number' && pg >= 1) setPage(pg);
    };
    sync();
    yMaterial.observe(sync);
    return () => yMaterial.unobserve(sync);
  }, [yMaterial]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File exceeds 10 MB limit');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`/api/rooms/${roomId}/files`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Upload failed');
        return;
      }
      toast.success('Material uploaded');
      await loadFiles();
      doc.transact(() => {
        yMaterial.set('fileId', data.id);
        yMaterial.set('page', 1);
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (fileId: string) => {
    const res = await fetch(`/api/rooms/${roomId}/files/${fileId}`, { method: 'DELETE' });
    if (res.ok) {
      setFiles((prev) => prev.filter((f) => f.id !== fileId));
      if (selectedId === fileId) setSelectedId(null);
      toast.success('File deleted');
    }
  };

  const selectFile = (fileId: string) => {
    doc.transact(() => {
      yMaterial.set('fileId', fileId);
      yMaterial.set('page', 1);
    });
  };

  const changePage = (nextPage: number) => {
    const clamped = Math.max(1, nextPage);
    doc.transact(() => {
      yMaterial.set('page', clamped);
    });
  };

  const activeFile = files.find((f) => f.id === selectedId) ?? files[0] ?? null;

  return (
    <div className="panel space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="label-mono">Study Materials</h3>
        <label className="border-border hover:bg-surface-2 inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium">
          <Upload className="size-3" />
          <span>{uploading ? 'Uploading...' : 'Upload PDF/Image'}</span>
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            onChange={handleUpload}
            className="hidden"
            disabled={uploading}
          />
        </label>
      </div>

      <p className="text-muted text-[11px]">
        Max 10 MB · Private to room members. Only open files from people you trust.
      </p>

      {files.length === 0 ? (
        <p className="text-muted text-xs">No uploaded PDFs or images yet.</p>
      ) : (
        <div className="space-y-2">
          <div className="max-h-28 space-y-1 overflow-y-auto">
            {files.map((f) => (
              <div
                key={f.id}
                className={`flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs ${
                  activeFile?.id === f.id ? 'bg-surface-2 text-accent' : 'text-fg/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectFile(f.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <FileText className="size-3.5 shrink-0" />
                  <span className="truncate">{f.file_name}</span>
                </button>
                {f.uploaded_by === currentUserId && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(f.id)}
                    aria-label="Delete material"
                    className="text-muted hover:text-danger"
                  >
                    <Trash2 className="size-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {activeFile?.signedUrl && (
            <div className="border-border/50 space-y-2 border-t pt-2">
              {activeFile.mime_type === 'application/pdf' ? (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted font-mono text-[11px]">Synced Page {page}</span>
                    <div className="flex gap-1">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => changePage(page - 1)}
                        disabled={page <= 1}
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => changePage(page + 1)}
                        aria-label="Next page"
                      >
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                  <iframe
                    key={`${activeFile.id}-${page}`}
                    src={`${activeFile.signedUrl}#page=${page}`}
                    title={activeFile.file_name}
                    className="border-border bg-bg h-56 w-full rounded border"
                  />
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeFile.signedUrl}
                  alt={activeFile.file_name}
                  className="border-border bg-bg max-h-56 w-full rounded border object-contain"
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
