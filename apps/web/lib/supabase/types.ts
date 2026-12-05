/**
 * Hand-maintained types mirroring supabase/migrations.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type TimerPhase = 'idle' | 'focus' | 'break';
export type TimerStatus = 'stopped' | 'running' | 'paused';
export type ReportStatus = 'pending' | 'processing' | 'ready' | 'failed';
export type FriendshipStatus = 'pending' | 'accepted' | 'blocked';
export type PresenceState = 'online' | 'studying' | 'away';
export type RoomVisibility = 'private' | 'friends' | 'link';
export type RoomKind = 'group' | 'duo';
export type RsvpStatus = 'going' | 'maybe' | 'declined';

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

export type ThemePref = 'dark' | 'light' | 'warm';
export type AccentPref = 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';
export type AvatarFrame = 'none' | 'aurora' | 'gold' | 'emerald';
export type LocalePref = 'en' | 'hi';

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  color: string;
  name_set: boolean;
  handle: string | null;
  timezone: string;
  bio: string | null;
  study_tags: string[];
  pronouns: string | null;
  show_activity: boolean;
  weekly_goal_minutes: number;
  streak_freezes: number;
  xp: number;
  leaderboard_opt_in: boolean;
  theme_pref: ThemePref;
  accent_pref: AccentPref;
  avatar_frame: AvatarFrame;
  locale: LocalePref;
  onboarding_completed: boolean;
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
  visibility: RoomVisibility;
  kind: RoomKind;
  weekly_goal_minutes: number;
  duo_pair_key: string | null;
  require_card_approval: boolean;
  emoji: string;
  banner_color: string;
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
  notes_snapshot: string | null;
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
  approved: boolean;
  created_by: string | null;
  created_at: string;
};

export type CardReview = {
  id: string;
  user_id: string;
  card_id: string;
  grade: number;
  reviewed_at: string;
};

export type RoomFile = {
  id: string;
  room_id: string;
  uploaded_by: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
};

export type AiUsageDaily = {
  scope_key: string;
  day: string;
  calls_count: number;
  chars_count: number;
};

export type SearchStudyHit = {
  kind: 'flashcard' | 'report' | 'notes';
  item_id: string;
  room_id: string;
  title: string;
  snippet: string;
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

export type Friendship = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
  responded_at: string | null;
};

export type FriendLink = {
  token: string;
  user_id: string;
  created_at: string;
  expires_at: string;
};

export type UserPresence = {
  user_id: string;
  status: PresenceState;
  room_id: string | null;
  updated_at: string;
};

export type RoomInvite = {
  room_id: string;
  invited_user_id: string;
  invited_by: string;
  created_at: string;
};

export type RoomBan = {
  room_id: string;
  user_id: string;
  banned_by: string | null;
  reason: string | null;
  created_at: string;
};

export type ScheduledSession = {
  id: string;
  room_id: string;
  created_by: string;
  title: string;
  starts_at: string;
  duration_minutes: number;
  timezone: string;
  recurrence_rule: string | null;
  created_at: string;
};

export type ScheduledSessionRsvp = {
  scheduled_id: string;
  user_id: string;
  status: RsvpStatus;
  updated_at: string;
};

export type ScheduledReminderLog = {
  scheduled_id: string;
  occurrence_at: string;
  reminder_kind: 't15' | 't0';
  sent_at: string;
};

export type RoomMessage = {
  id: number;
  room_id: string;
  user_id: string;
  body: string;
  created_at: string;
  deleted_at: string | null;
};

export type Notification = {
  id: string;
  user_id: string;
  type: string;
  payload: Record<string, Json | undefined>;
  read_at: string | null;
  created_at: string;
};

export type NotificationPrefs = {
  user_id: string;
  invites_enabled: boolean;
  reminders_enabled: boolean;
  friends_enabled: boolean;
  quiet_start_hour: number | null;
  quiet_end_hour: number | null;
  muted_room_ids: string[];
  updated_at: string;
};

export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
};

export type UserReport = {
  id: string;
  reporter_id: string;
  target_user_id: string | null;
  room_id: string | null;
  message_id: number | null;
  reason: string;
  created_at: string;
};

export type UserAchievement = {
  user_id: string;
  achievement_id: string;
  unlocked_at: string;
};

export type LeaderboardEntry = {
  user_id: string;
  display_name: string;
  handle: string | null;
  avatar_url: string | null;
  color: string;
  avatar_frame: AvatarFrame;
  xp: number;
  weekly_focus_seconds: number;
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
      card_reviews: Table<CardReview, 'user_id' | 'card_id' | 'grade'>;
      room_files: Table<
        RoomFile,
        'room_id' | 'uploaded_by' | 'file_name' | 'storage_path' | 'mime_type' | 'size_bytes'
      >;
      ai_usage_daily: Table<AiUsageDaily, 'scope_key'>;
      activity_events: Table<ActivityEvent, 'room_id' | 'type'>;
      focus_logs: Table<FocusLog, 'user_id' | 'room_id' | 'focus_seconds'>;
      session_action_checks: Table<SessionActionCheck, 'session_id' | 'user_id' | 'item_index'>;
      friendships: Table<Friendship, 'requester_id' | 'addressee_id'>;
      friend_links: Table<FriendLink, 'user_id'>;
      user_presence: Table<UserPresence, 'user_id'>;
      room_invites: Table<RoomInvite, 'room_id' | 'invited_user_id' | 'invited_by'>;
      room_bans: Table<RoomBan, 'room_id' | 'user_id'>;
      scheduled_sessions: Table<ScheduledSession, 'room_id' | 'created_by' | 'title' | 'starts_at'>;
      scheduled_session_rsvps: Table<ScheduledSessionRsvp, 'scheduled_id' | 'user_id' | 'status'>;
      scheduled_reminder_logs: Table<
        ScheduledReminderLog,
        'scheduled_id' | 'occurrence_at' | 'reminder_kind'
      >;
      room_messages: Table<RoomMessage, 'room_id' | 'user_id' | 'body'>;
      notifications: Table<Notification, 'user_id' | 'type'>;
      notification_prefs: Table<NotificationPrefs, 'user_id'>;
      push_subscriptions: Table<PushSubscriptionRow, 'user_id' | 'endpoint' | 'p256dh' | 'auth'>;
      user_reports: Table<UserReport, 'reporter_id' | 'reason'>;
      user_achievements: Table<UserAchievement, 'user_id' | 'achievement_id'>;
    };
    Views: {
      daily_focus: {
        Row: { user_id: string; day: string; focus_seconds: number };
        Relationships: [];
      };
    };
    Functions: {
      is_room_member: { Args: { rid: string }; Returns: boolean };
      are_friends: { Args: { u1: string; u2: string }; Returns: boolean };
      is_blocked: { Args: { u1: string; u2: string }; Returns: boolean };
      join_room: { Args: { p_slug: string }; Returns: string };
      get_due_cards: {
        Args: { p_limit?: number; p_room_id?: string | null; p_session_id?: string | null };
        Returns: DueCard[];
      };
      resolve_room_slug: { Args: { p_slug: string }; Returns: string };
      rotate_room_slug: { Args: { p_room_id: string }; Returns: string };
      accept_friend_link: { Args: { p_token: string }; Returns: string };
      search_study_content: {
        Args: { p_query: string; p_limit?: number };
        Returns: SearchStudyHit[];
      };
      get_friends_weekly_leaderboard: {
        Args: Record<string, never>;
        Returns: LeaderboardEntry[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
