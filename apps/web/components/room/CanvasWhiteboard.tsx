'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Pen, Square, Trash2, Type, Undo2 } from 'lucide-react';
import type * as Y from 'yjs';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { triggerHaptic } from '@/lib/mobile/haptics';
import type { YDocStatus } from '@/lib/yjs/useYDoc';

type Tool = 'pen' | 'eraser' | 'rect' | 'text';

export type CanvasElement =
  | {
      id: string;
      authorId: string;
      kind: 'stroke';
      color: string;
      width: number;
      points: Array<{ x: number; y: number }>;
    }
  | {
      id: string;
      authorId: string;
      kind: 'rect';
      color: string;
      width: number;
      x: number;
      y: number;
      w: number;
      h: number;
    }
  | {
      id: string;
      authorId: string;
      kind: 'text';
      color: string;
      x: number;
      y: number;
      text: string;
    };

/**
 * Lightweight Y.Array-backed HTML5 <canvas> whiteboard fallback.
 * Activated via NEXT_PUBLIC_WHITEBOARD=fallback or if tldraw fails to load.
 */
export function CanvasWhiteboard({
  doc,
  status,
  userId,
  color,
}: {
  doc: Y.Doc;
  status: YDocStatus;
  userId: string;
  color: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tool, setTool] = useState<Tool>('pen');
  const [elements, setElements] = useState<CanvasElement[]>([]);
  const draftRef = useRef<CanvasElement | null>(null);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const penActiveRef = useRef(false);

  const yElements = doc.getArray<CanvasElement>('canvas-elements');

  useEffect(() => {
    const syncFromY = () => {
      setElements(yElements.toArray());
    };
    syncFromY();
    yElements.observe(syncFromY);
    return () => yElements.unobserve(syncFromY);
  }, [yElements]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const drawElement = (el: CanvasElement) => {
      ctx.strokeStyle = el.color;
      ctx.fillStyle = el.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (el.kind === 'stroke') {
        if (el.points.length < 2) return;
        ctx.lineWidth = el.width;
        ctx.beginPath();
        ctx.moveTo(el.points[0]!.x, el.points[0]!.y);
        for (let i = 1; i < el.points.length; i++) {
          ctx.lineTo(el.points[i]!.x, el.points[i]!.y);
        }
        ctx.stroke();
      } else if (el.kind === 'rect') {
        ctx.lineWidth = el.width;
        ctx.strokeRect(el.x, el.y, el.w, el.h);
      } else if (el.kind === 'text') {
        ctx.font = '15px Inter, sans-serif';
        ctx.fillText(el.text, el.x, el.y);
      }
    };

    for (const el of elements) drawElement(el);
    if (draftRef.current) drawElement(draftRef.current);

    ctx.restore();
  }, [elements]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      redraw();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [redraw]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary) return;
    if (e.pointerType === 'pen') {
      penActiveRef.current = true;
    } else if (e.pointerType === 'touch' && penActiveRef.current) {
      // Palm rejection when stylus was recently active
      return;
    }

    const pt = getPoint(e);
    if (tool === 'text') {
      const text = window.prompt('Enter text label:');
      if (text && text.trim()) {
        triggerHaptic('light');
        yElements.push([
          {
            id: crypto.randomUUID(),
            authorId: userId,
            kind: 'text',
            color,
            x: pt.x,
            y: pt.y,
            text: text.trim(),
          },
        ]);
      }
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    startPtRef.current = pt;

    if (tool === 'pen' || tool === 'eraser') {
      draftRef.current = {
        id: crypto.randomUUID(),
        authorId: userId,
        kind: 'stroke',
        color: tool === 'eraser' ? '#12121a' : color,
        width: tool === 'eraser' ? 18 : 2.5,
        points: [pt],
      };
    } else if (tool === 'rect') {
      draftRef.current = {
        id: crypto.randomUUID(),
        authorId: userId,
        kind: 'rect',
        color,
        width: 2,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
      };
    }
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary || !draftRef.current || !startPtRef.current) return;
    if (e.pointerType === 'touch' && penActiveRef.current) return;
    const pt = getPoint(e);
    if (draftRef.current.kind === 'stroke') {
      draftRef.current.points.push(pt);
    } else if (draftRef.current.kind === 'rect') {
      draftRef.current.w = pt.x - startPtRef.current.x;
      draftRef.current.h = pt.y - startPtRef.current.y;
    }
    redraw();
  };

  const handlePointerUp = () => {
    if (penActiveRef.current) {
      window.setTimeout(() => {
        penActiveRef.current = false;
      }, 1200);
    }
    if (!draftRef.current) return;
    triggerHaptic('light');
    yElements.push([draftRef.current]);
    draftRef.current = null;
    startPtRef.current = null;
    redraw();
  };

  const handleUndo = () => {
    const arr = yElements.toArray();
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i]?.authorId === userId) {
        yElements.delete(i, 1);
        return;
      }
    }
  };

  const handleClear = () => {
    if (yElements.length > 0) {
      yElements.delete(0, yElements.length);
    }
  };

  return (
    <div className="bg-surface flex h-full w-full flex-col">
      <div className="border-border/50 flex shrink-0 items-center justify-between border-b px-3 py-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Pen tool"
            className={cn(tool === 'pen' && 'bg-surface-2 text-accent')}
            onClick={() => setTool('pen')}
          >
            <Pen className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Rectangle tool"
            className={cn(tool === 'rect' && 'bg-surface-2 text-accent')}
            onClick={() => setTool('rect')}
          >
            <Square className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Text tool"
            className={cn(tool === 'text' && 'bg-surface-2 text-accent')}
            onClick={() => setTool('text')}
          >
            <Type className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Eraser tool"
            className={cn(tool === 'eraser' && 'bg-surface-2 text-accent')}
            onClick={() => setTool('eraser')}
          >
            <Eraser className="size-4" />
          </Button>
          <div className="bg-border mx-1.5 h-4 w-px" />
          <Button variant="ghost" size="icon-sm" aria-label="Undo" onClick={handleUndo}>
            <Undo2 className="size-4" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Clear board" onClick={handleClear}>
            <Trash2 className="size-4" />
          </Button>
        </div>

        <span className="text-muted font-mono text-[11px] uppercase tracking-wider">
          Canvas Fallback · {status}
        </span>
      </div>

      <div ref={containerRef} className="relative flex-1 touch-none overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="block h-full w-full cursor-crosshair"
        />
      </div>
    </div>
  );
}
