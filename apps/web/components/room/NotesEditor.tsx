'use client';

import { useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  CalendarPlus,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListTodo,
} from 'lucide-react';
import { useYDoc, type YDocStatus } from '@/lib/yjs/useYDoc';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Profile } from '@/lib/supabase/types';
import type { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';

const EDIT_EVENT_THROTTLE_MS = 60_000;

function NotesEditorInner({
  roomId,
  doc,
  provider,
  status,
  profile,
  activeSessionId,
  onRegisterTextGetter,
}: {
  roomId: string;
  doc: Y.Doc;
  provider: HocuspocusProvider;
  status: YDocStatus;
  profile: Profile;
  activeSessionId?: string | null;
  onRegisterTextGetter?: (getter: () => string) => void;
}) {
  const lastEmitRef = useRef<number>(0);
  const activeSessionRef = useRef(activeSessionId);
  activeSessionRef.current = activeSessionId;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ history: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: 'Start typing shared notes here...' }),
      Collaboration.configure({ document: doc }),
      CollaborationCursor.configure({
        provider,
        user: { name: profile.display_name, color: profile.color },
      }),
    ],
    editorProps: {
      attributes: { class: 'prose-notes' },
    },
    onUpdate: ({ transaction }) => {
      if (!transaction.docChanged) return;
      // Ignore remote Yjs sync transactions when emitting local note_edited events
      if (transaction.getMeta('y-sync$')) return;

      const now = Date.now();
      if (now - lastEmitRef.current < EDIT_EVENT_THROTTLE_MS) return;
      lastEmitRef.current = now;

      void fetch('/api/activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          type: 'note_edited',
          sessionId: activeSessionRef.current ?? undefined,
        }),
      }).catch(() => {});
    },
  });

  useEffect(() => {
    if (editor && onRegisterTextGetter) {
      onRegisterTextGetter(() => editor.getText());
    }
  }, [editor, onRegisterTextGetter]);

  useEffect(() => {
    if (editor && provider) {
      editor.commands.updateUser({ name: profile.display_name, color: profile.color });
    }
  }, [editor, provider, profile]);

  if (!editor) {
    return (
      <div className="text-muted flex h-full items-center justify-center text-sm">
        Loading editor...
      </div>
    );
  }

  const active = (name: string, attrs?: object) => editor.isActive(name, attrs);

  const insertTodayDate = () => {
    const today = new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    editor.chain().focus().insertContent(`${today} `).run();
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-border/50 flex shrink-0 flex-wrap items-center gap-1 border-b p-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Heading 1"
          className={cn(active('heading', { level: 1 }) && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Heading 2"
          className={cn(active('heading', { level: 2 }) && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Heading 3"
          className={cn(active('heading', { level: 3 }) && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="size-4" />
        </Button>
        <div className="bg-border mx-1.5 h-4 w-px" />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Bold"
          className={cn(active('bold') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Italic"
          className={cn(active('italic') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Inline code"
          className={cn(active('code') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          <Code className="size-4" />
        </Button>
        <div className="bg-border mx-1.5 h-4 w-px" />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Bullet list"
          className={cn(active('bulletList') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Task list"
          className={cn(active('taskList') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <ListTodo className="size-4" />
        </Button>
        <div className="bg-border mx-1.5 h-4 w-px" />
        <Button
          variant="ghost"
          size="sm"
          onClick={insertTodayDate}
          title="Insert today's date"
          className="text-muted hover:text-fg h-8 gap-1.5 px-2 text-xs"
        >
          <CalendarPlus className="size-3.5" />
          <span className="hidden sm:inline">Today</span>
        </Button>
        <div className="flex-1" />
        {status !== 'connected' && (
          <span className="text-warn font-mono text-[11px] font-medium">Reconnecting...</span>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
        <EditorContent editor={editor} className="mx-auto max-w-2xl" />
      </div>
    </div>
  );
}

export function NotesEditor({
  roomId,
  profile,
  activeSessionId,
  onStatusChange,
  onRegisterTextGetter,
}: {
  roomId: string;
  profile: Profile;
  activeSessionId?: string | null;
  onStatusChange?: (status: YDocStatus) => void;
  onRegisterTextGetter?: (getter: () => string) => void;
}) {
  const { doc, provider, status } = useYDoc(roomId, 'notes');

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  if (!provider) {
    return (
      <div className="text-muted flex h-full items-center justify-center text-sm">
        Connecting to notes...
      </div>
    );
  }

  return (
    <NotesEditorInner
      roomId={roomId}
      doc={doc}
      provider={provider}
      status={status}
      profile={profile}
      activeSessionId={activeSessionId}
      onRegisterTextGetter={onRegisterTextGetter}
    />
  );
}
