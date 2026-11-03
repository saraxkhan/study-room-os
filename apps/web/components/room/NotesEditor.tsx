'use client';

import { useEffect } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Heading1, Heading2, Heading3, Italic, List, ListTodo, Code } from 'lucide-react';
import { useYDoc, type YDocStatus } from '@/lib/yjs/useYDoc';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Profile } from '@/lib/supabase/types';
import type { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';

function NotesEditorInner({
  doc,
  provider,
  status,
  profile,
}: {
  doc: Y.Doc;
  provider: HocuspocusProvider;
  status: YDocStatus;
  profile: Profile;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ history: false }), // history is handled by Yjs
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: 'Start typing here...' }),
      Collaboration.configure({ document: doc }),
      CollaborationCursor.configure({
        provider,
        user: { name: profile.display_name, color: profile.color },
      }),
    ],
    editorProps: {
      attributes: { class: 'prose-notes' },
    },
  });

  // Re-inject presence if profile changes
  useEffect(() => {
    if (editor && provider) {
      editor.commands.updateUser({ name: profile.display_name, color: profile.color });
    }
  }, [editor, provider, profile]);

  if (!editor) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted">
        Loading editor...
      </div>
    );
  }

  const active = (name: string, attrs?: object) => editor.isActive(name, attrs);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b p-2">
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(active('heading', { level: 1 }) && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(active('heading', { level: 2 }) && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(active('heading', { level: 3 }) && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="size-4" />
        </Button>
        <div className="mx-2 h-4 w-px bg-border" />
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(active('bold') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(active('italic') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(active('code') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          <Code className="size-4" />
        </Button>
        <div className="mx-2 h-4 w-px bg-border" />
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(active('bulletList') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(active('taskList') && 'bg-surface-2 text-accent')}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <ListTodo className="size-4" />
        </Button>
        <div className="flex-1" />
        {status !== 'connected' && (
          <span className="text-[11px] font-medium text-warn">Reconnecting...</span>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-6 py-8">
        <EditorContent editor={editor} className="mx-auto max-w-2xl" />
      </div>
    </div>
  );
}

export function NotesEditor({ roomId, profile }: { roomId: string; profile: Profile }) {
  const { doc, provider, status } = useYDoc(roomId, 'notes');

  if (!provider) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted">
        Connecting to notes...
      </div>
    );
  }

  return <NotesEditorInner doc={doc} provider={provider} status={status} profile={profile} />;
}
