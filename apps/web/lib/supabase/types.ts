/**
 * Hand-maintained types mirroring supabase/migrations. Regenerate with
 * `supabase gen types typescript --linked > lib/supabase/types.ts` once a
 * project is linked, if you prefer generated types.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type TimerPhase = 'idle' | 'focus' | 'break';
export type TimerStatus = 'stopped' | 'running' | 'paused';
export type ReportStatus = 'pending' | 'processing' | 'ready' | 'failed';
export type ActivityType =
  | 'joined'
  | 'left'
  | 'timer_started'
  | 'timer_paused'
  | 'timer_resumed'
  | 'timer_skipped'
  | 'phase_changed'
  | 'note_edited'
  | 'board_edited'
  | 'session_started'
  | 'session_ended'
  | 'message';

type Table<Row, Required extends keyof Row = never> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  color: string;
  name_set: boolean;
  created_at: string;
};

export type Room = {
  id: string;
  slug: string;
  name: string;
  owner_id: string;
  focus_mode: boolean;
  focus_seconds: number;
  break_seconds: number;
  transcription_allowed: boolean;
  created_at: string;
};

export type RoomMember = {
  room_id: string;
  user_id: string;
  role: 'owner' | 'member';
  joined_at: string;
};

export type RoomTimer = {
  room_id: string;
  phase: TimerPhase;
  status: TimerStatus;
  phase_started_at: string | null;
  phase_duration_seconds: number;
  remaining_at_pause: number | null;
  cycle: number;
  updated_at: string;
};

export type Session = {
  id: string;
  room_id: string;
  started_by: string;
  started_at: string;
  ended_at: string | null;
  transcription_on: boolean;
};

export type RoomDocument = {
  room_id: string;
  name: 'notes' | 'board';
  state: string;
  updated_at: string;
};

export type TranscriptSegment = {
  id: number;
  session_id: string;
  room_id: string;
  speaker_id: string | null;
  text: string;
  offset_seconds: number;
  created_at: string;
};

export type KeyConcept = { name: string; definition: string; related: string[] };
export type ActionItem = { text: string };

export type SessionReport = {
  session_id: string;
  room_id: string;
  status: ReportStatus;
  summary: string | null;
  key_concepts: KeyConcept[];
  action_items: ActionItem[];
  error: string | null;
  created_at: string;
  updated_at: string;
};

export type Flashcard = {
  id: string;
  room_id: string;
  session_id: string | null;
  topic: string | null;
  front: string;
  back: string;
  created_at: string;
};

export type CardProgress = {
  user_id: string;
  card_id: string;
  ease: number;
  interval_days: number;
  repetitions: number;
  due_at: string;
  last_reviewed_at: string | null;
};

export type ActivityEvent = {
  id: number;
  room_id: string;
  session_id: string | null;
  user_id: string | null;
  type: ActivityType;
  payload: Record<string, Json | undefined>;
  created_at: string;
};

export type FocusLog = {
  id: number;
  user_id: string;
  room_id: string;
  session_id: string | null;
  day: string;
  focus_seconds: number;
  created_at: string;
};

export type DueCard = {
  card_id: string;
  room_id: string;
  topic: string | null;
  front: string;
  back: string;
  ease: number;
  interval_days: number;
  repetitions: number;
};

export type SessionActionCheck = {
  session_id: string;
  user_id: string;
  item_index: number;
  checked: boolean;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, 'id'>;
      rooms: Table<Room, 'name' | 'owner_id'>;
      room_members: Table<RoomMember, 'room_id' | 'user_id'>;
      room_timers: Table<RoomTimer, 'room_id'>;
      sessions: Table<Session, 'room_id' | 'started_by'>;
      room_documents: Table<RoomDocument, 'room_id' | 'name' | 'state'>;
      transcript_segments: Table<TranscriptSegment, 'session_id' | 'room_id' | 'text'>;
      session_reports: Table<SessionReport, 'session_id' | 'room_id'>;
      flashcards: Table<Flashcard, 'room_id' | 'front' | 'back'>;
      card_progress: Table<CardProgress, 'user_id' | 'card_id'>;
      activity_events: Table<ActivityEvent, 'room_id' | 'type'>;
      focus_logs: Table<FocusLog, 'user_id' | 'room_id' | 'focus_seconds'>;
      session_action_checks: Table<SessionActionCheck, 'session_id' | 'user_id' | 'item_index'>;
    };
    Views: {
      daily_focus: {
        Row: { user_id: string; day: string; focus_seconds: number };
        Relationships: [];
      };
    };
    Functions: {
      is_room_member: { Args: { rid: string }; Returns: boolean };
      join_room: { Args: { p_slug: string }; Returns: string };
      get_due_cards: {
        Args: { p_limit?: number; p_room_id?: string | null; p_session_id?: string | null };
        Returns: DueCard[];
      };
      resolve_room_slug: { Args: { p_slug: string }; Returns: string };
      rotate_room_slug: { Args: { p_room_id: string }; Returns: string };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
