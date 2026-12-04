import type { ActivityType } from '@/lib/supabase/types';

export function formatActivityLabel(
  type: ActivityType,
  actorName: string | null | undefined,
  payload?: Record<string, unknown>,
): string {
  const actor = actorName || 'Someone';
  switch (type) {
    case 'joined':
      return `${actor} joined the room`;
    case 'left':
      return `${actor} left the room`;
    case 'timer_started':
      return `${actor} started focus timer`;
    case 'timer_paused':
      return `${actor} paused the timer`;
    case 'timer_resumed':
      return `${actor} resumed the timer`;
    case 'timer_skipped': {
      const to = typeof payload?.to === 'string' ? payload.to : 'next phase';
      return `${actor} skipped to ${to}`;
    }
    case 'phase_changed': {
      const to = typeof payload?.to === 'string' ? payload.to : 'next phase';
      return to === 'idle' ? 'Timer reset' : `Phase switched to ${to}`;
    }
    case 'note_edited':
      return `${actor} edited shared notes`;
    case 'board_edited':
      return `${actor} drew on the whiteboard`;
    case 'session_started':
      return payload?.transcription
        ? `${actor} started a session (transcription enabled)`
        : `${actor} started a study session`;
    case 'session_ended':
      return `${actor} ended the study session`;
    case 'message':
      return `${actor} sent a message`;
  }
}
