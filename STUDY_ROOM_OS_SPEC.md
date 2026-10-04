# Study Room OS: Full Build Specification

> **Instructions for the AI coding agent (read first)**
> You are building this project end to end. Work through the phases in Section 14 **in order**. After each phase: run `pnpm typecheck && pnpm lint`, start the app, verify the phase's acceptance criteria, and fix problems before moving on. Do not skip Row Level Security. Do not hardcode secrets; read everything from environment variables and keep `.env.example` current. When you need a secret or an external account that does not exist yet, stop and list exactly what the human must create (see Section 3), then continue with mocks where possible. Prefer boring, well-documented solutions over clever ones.

---

## 1. Product Overview

**Study Room OS** is a virtual study room. Students join with a link and get:

1. A **shared whiteboard** (real-time, conflict-free)
2. **Shared rich-text notes** (real-time, with live cursors)
3. A **synced Pomodoro timer** (server-authoritative)
4. **Voice chat** with a "focus mode" that auto-mutes everyone during focus blocks
5. **Presence** (who is online, what they are doing) and a live activity feed
6. An **AI layer** that (with explicit consent) transcribes discussion, then produces a session report: summary, key concepts, action items, and **flashcards**
7. **Spaced repetition** (SM-2) for those flashcards, plus streaks and a focus heatmap
8. **Session replay**: a timeline of events from the session

**Target users:** college and exam-prep study groups.
**Tagline:** "Study with friends, even when you're not in the same city."

### Non-goals (v1)
Mobile native apps, video (voice only), payments, institution/admin dashboards.

---

## 2. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Monorepo | pnpm workspaces | `apps/web`, `apps/collab`, `supabase/` |
| Frontend | Next.js 15 (App Router), React 19, TypeScript (strict) | |
| Styling | Tailwind CSS + shadcn/ui + lucide-react | Dark-first design |
| State | Zustand (client state), TanStack Query (server state) | |
| Whiteboard | `tldraw` synced via Yjs | See 8.2 |
| Notes editor | Tiptap + `@tiptap/extension-collaboration` + `@tiptap/extension-collaboration-cursor` | Yjs-backed |
| Real-time docs | Yjs + Hocuspocus server (`apps/collab`) | Persisted to Supabase Postgres |
| Auth / DB / Presence | Supabase (Auth, Postgres, Realtime) | |
| Voice | LiveKit Cloud (WebRTC), `livekit-client`, `@livekit/components-react`, `livekit-server-sdk` | |
| Speech to text | OpenAI transcription API (default), pluggable | Audio is never stored |
| LLM | Provider-agnostic wrapper (`lib/ai/llm.ts`), default Anthropic Claude via `@anthropic-ai/sdk`; model name from env | |
| Validation | Zod | Every API route validates input |
| Testing | Vitest (unit), Playwright (e2e smoke) | |
| Hosting | Web on Vercel; collab server on Railway / Fly.io / Render (needs long-lived WebSockets) | Vercel cannot host the WebSocket server |

---

## 3. Manual Setup Checklist (human must do these)

The agent cannot create these accounts. Ask the human to complete them and fill `.env.local`.

1. **Supabase project** at supabase.com. Collect: Project URL, `anon` key, `service_role` key, JWT secret (Settings, API), DB connection string.
   - Auth, Providers: enable **Email** (magic link) and **Google** (optional). Enable **Anonymous sign-ins** (lets guests join through a link).
   - Auth, URL Configuration: add `http://localhost:3000` and the production URL to redirect URLs.
2. **LiveKit Cloud project** at cloud.livekit.io. Collect: WebSocket URL (`wss://...livekit.cloud`), API Key, API Secret.
3. **OpenAI API key** (transcription) and **Anthropic API key** (reports). Either can be swapped for another provider in `lib/ai/`.
4. **Hosting accounts**: Vercel (web) and Railway or Fly.io (collab server).

---

## 4. Repository Structure

```
study-room-os/
├─ package.json                  # workspace root, scripts
├─ pnpm-workspace.yaml
├─ .env.example
├─ README.md
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/
│  │  ├─ 0001_init.sql           # tables, functions, triggers
│  │  ├─ 0002_rls.sql            # RLS policies
│  │  └─ 0003_realtime.sql       # publication setup
│  └─ seed.sql                   # optional dev seed
├─ apps/
│  ├─ web/                       # Next.js app
│  │  ├─ app/
│  │  │  ├─ (marketing)/page.tsx            # landing page
│  │  │  ├─ (auth)/login/page.tsx
│  │  │  ├─ auth/callback/route.ts          # supabase code exchange
│  │  │  ├─ dashboard/page.tsx              # my rooms, streak, heatmap
│  │  │  ├─ r/[slug]/page.tsx               # join gate (invite link)
│  │  │  ├─ room/[roomId]/page.tsx          # THE ROOM (main screen)
│  │  │  ├─ room/[roomId]/replay/[sessionId]/page.tsx
│  │  │  ├─ report/[sessionId]/page.tsx     # AI session report
│  │  │  ├─ study/page.tsx                  # spaced repetition review
│  │  │  └─ api/
│  │  │     ├─ time/route.ts                # server clock
│  │  │     ├─ rooms/route.ts               # POST create room
│  │  │     ├─ rooms/[roomId]/timer/route.ts
│  │  │     ├─ rooms/[roomId]/sessions/route.ts          # start session
│  │  │     ├─ sessions/[sessionId]/end/route.ts         # end + finalize
│  │  │     ├─ sessions/[sessionId]/transcribe/route.ts  # audio chunk to text
│  │  │     ├─ sessions/[sessionId]/report/route.ts      # GET report status
│  │  │     ├─ livekit/token/route.ts
│  │  │     ├─ flashcards/review/route.ts
│  │  │     └─ activity/route.ts
│  │  ├─ components/
│  │  │  ├─ room/ (RoomShell, TopBar, Sidebar, TimerHud, PresenceStack,
│  │  │  │         ActivityFeed, Whiteboard, NotesEditor, VoicePanel,
│  │  │  │         ConsentDialog, SessionControls)
│  │  │  ├─ dashboard/ (RoomCard, StreakCard, FocusHeatmap)
│  │  │  ├─ study/ (FlashcardDeck, RatingButtons)
│  │  │  ├─ report/ (SummaryCard, ConceptGraph, CardList)
│  │  │  └─ ui/ (shadcn components)
│  │  ├─ lib/
│  │  │  ├─ supabase/ (client.ts, server.ts, middleware.ts, admin.ts)
│  │  │  ├─ timer/ (compute.ts, useServerClock.ts, useRoomTimer.ts)
│  │  │  ├─ yjs/ (useYDoc.ts, useTldrawYjsStore.ts)
│  │  │  ├─ livekit/ (useVoice.ts)
│  │  │  ├─ ai/ (llm.ts, transcribe.ts, report.ts, prompts.ts, schema.ts)
│  │  │  ├─ srs/sm2.ts
│  │  │  ├─ streaks.ts
│  │  │  ├─ auth/requireMember.ts
│  │  │  └─ env.ts                          # zod-validated env
│  │  ├─ middleware.ts                      # session refresh + route guard
│  │  └─ tests/
│  └─ collab/                   # Hocuspocus server
│     ├─ src/index.ts
│     ├─ src/auth.ts
│     ├─ src/persistence.ts
│     ├─ Dockerfile
│     └─ package.json
└─ packages/
   └─ shared/                   # shared zod schemas + types (optional)
```

---

## 5. Environment Variables (`.env.example`)

```bash
# ---------- Supabase ----------
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=          # server only, NEVER expose to the client

# ---------- Collab server ----------
NEXT_PUBLIC_COLLAB_WS_URL=ws://localhost:1234   # wss://... in production
# apps/collab only:
COLLAB_PORT=1234
SUPABASE_URL=                        # same as NEXT_PUBLIC_SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY=

# ---------- LiveKit ----------
NEXT_PUBLIC_LIVEKIT_URL=wss://YOUR-PROJECT.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=

# ---------- AI ----------
OPENAI_API_KEY=                      # transcription
TRANSCRIBE_MODEL=whisper-1
ANTHROPIC_API_KEY=                   # report generation
AI_MODEL=                            # set to a current Claude model id from Anthropic docs

# ---------- App ----------
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

`lib/env.ts` must parse these with Zod and throw a readable error at boot if any required variable is missing. Server-only variables must never be imported from client components.

---

## 6. Database Schema (Supabase / Postgres)

Put the following in `supabase/migrations/`. Apply with the Supabase CLI (`supabase db push`) or paste into the SQL editor in this order.

### 6.1 `0001_init.sql`

```sql
-- ============ PROFILES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  avatar_url text,
  color text not null default '#6366f1',          -- cursor / presence colour
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, color)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',
             split_part(coalesce(new.email, 'guest'), '@', 1), 'Student'),
    (array['#6366f1','#22c55e','#f59e0b','#ec4899','#06b6d4','#ef4444','#a855f7'])
      [1 + floor(random() * 7)::int]
  );
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ============ ROOMS ============
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique default substr(replace(gen_random_uuid()::text,'-',''),1,8),
  name text not null check (char_length(name) between 1 and 80),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  focus_mode boolean not null default true,         -- auto-mute during focus
  focus_seconds int not null default 1500 check (focus_seconds between 60 and 7200),
  break_seconds int not null default 300  check (break_seconds between 60 and 3600),
  transcription_allowed boolean not null default false,  -- owner opt-in for AI transcription
  created_at timestamptz not null default now()
);

create table public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index on public.room_members (user_id);

-- ============ TIMER (server-authoritative; written ONLY via service role) ============
create table public.room_timers (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  phase text not null default 'idle' check (phase in ('idle','focus','break')),
  status text not null default 'stopped' check (status in ('stopped','running','paused')),
  phase_started_at timestamptz,           -- server time when the running phase began
  phase_duration_seconds int not null default 1500,
  remaining_at_pause int,                 -- seconds left when paused
  cycle int not null default 0,           -- increments each phase change (idempotency token)
  updated_at timestamptz not null default now()
);

-- ============ SESSIONS ============
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  started_by uuid not null references public.profiles(id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  transcription_on boolean not null default false
);
-- only one active session per room
create unique index one_active_session_per_room
  on public.sessions (room_id) where ended_at is null;
create index on public.sessions (room_id, started_at desc);

-- ============ COLLAB DOCUMENT STATE (Yjs binary; service role only) ============
create table public.room_documents (
  room_id uuid not null references public.rooms(id) on delete cascade,
  name text not null check (name in ('notes','board')),
  state bytea not null,
  updated_at timestamptz not null default now(),
  primary key (room_id, name)
);

-- ============ TRANSCRIPT + REPORT ============
create table public.transcript_segments (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.sessions(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  speaker_id uuid references public.profiles(id),
  text text not null,
  offset_seconds int not null default 0,   -- seconds since session start
  created_at timestamptz not null default now()
);
create index on public.transcript_segments (session_id, offset_seconds);

create table public.session_reports (
  session_id uuid primary key references public.sessions(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','processing','ready','failed')),
  summary text,
  key_concepts jsonb not null default '[]'::jsonb,   -- [{name, definition, related:[names]}]
  action_items jsonb not null default '[]'::jsonb,   -- [{text}]
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ FLASHCARDS + SPACED REPETITION ============
create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  topic text,
  front text not null,
  back text not null,
  created_at timestamptz not null default now()
);
create index on public.flashcards (room_id);

create table public.card_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  ease real not null default 2.5,
  interval_days int not null default 0,
  repetitions int not null default 0,
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  primary key (user_id, card_id)
);
create index on public.card_progress (user_id, due_at);

-- ============ ACTIVITY FEED + FOCUS LOGS ============
create table public.activity_events (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  type text not null check (type in
    ('joined','left','timer_started','timer_paused','timer_resumed','timer_skipped',
     'phase_changed','note_edited','board_edited','session_started','session_ended','message')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.activity_events (room_id, created_at desc);
create index on public.activity_events (session_id, created_at);

create table public.focus_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  day date not null default (now() at time zone 'utc')::date,
  focus_seconds int not null check (focus_seconds > 0),
  created_at timestamptz not null default now()
);
create index on public.focus_logs (user_id, day);

create view public.daily_focus with (security_invoker = true) as
  select user_id, day, sum(focus_seconds)::int as focus_seconds
  from public.focus_logs group by user_id, day;

-- ============ HELPER FUNCTIONS ============
create or replace function public.is_room_member(rid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.room_members where room_id = rid and user_id = auth.uid()
  );
$$;

-- Rooms: add owner as member + create timer row automatically
create or replace function public.handle_new_room()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.room_members (room_id, user_id, role) values (new.id, new.owner_id, 'owner');
  insert into public.room_timers (room_id, phase_duration_seconds) values (new.id, new.focus_seconds);
  return new;
end $$;

create trigger on_room_created
after insert on public.rooms
for each row execute function public.handle_new_room();

-- Join by invite slug (the ONLY way to become a member)
create or replace function public.join_room(p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into rid from public.rooms where slug = p_slug;
  if rid is null then raise exception 'room not found'; end if;
  insert into public.room_members (room_id, user_id) values (rid, auth.uid())
    on conflict do nothing;
  return rid;
end $$;
revoke all on function public.join_room(text) from public, anon;
grant execute on function public.join_room(text) to authenticated;

-- Cards due for the current user (RLS applies: security invoker)
create or replace function public.get_due_cards(p_limit int default 20)
returns table (card_id uuid, room_id uuid, topic text, front text, back text,
               ease real, interval_days int, repetitions int)
language sql stable security invoker set search_path = public as $$
  select f.id, f.room_id, f.topic, f.front, f.back,
         coalesce(p.ease, 2.5::real), coalesce(p.interval_days, 0), coalesce(p.repetitions, 0)
  from public.flashcards f
  left join public.card_progress p on p.card_id = f.id and p.user_id = auth.uid()
  where p.card_id is null or p.due_at <= now()
  order by coalesce(p.due_at, f.created_at)
  limit p_limit;
$$;
```

### 6.2 `0002_rls.sql`

```sql
alter table public.profiles            enable row level security;
alter table public.rooms               enable row level security;
alter table public.room_members        enable row level security;
alter table public.room_timers         enable row level security;
alter table public.sessions            enable row level security;
alter table public.room_documents      enable row level security;  -- no policies = service role only
alter table public.transcript_segments enable row level security;
alter table public.session_reports     enable row level security;
alter table public.flashcards          enable row level security;
alter table public.card_progress       enable row level security;
alter table public.activity_events     enable row level security;
alter table public.focus_logs          enable row level security;

-- profiles: you can read profiles of people who share a room with you, and yourself
create policy "profiles_select" on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from public.room_members a
    join public.room_members b on a.room_id = b.room_id
    where a.user_id = auth.uid() and b.user_id = profiles.id)
);
create policy "profiles_update_own" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- rooms
create policy "rooms_select" on public.rooms for select
  using (public.is_room_member(id) or owner_id = auth.uid());
create policy "rooms_insert" on public.rooms for insert
  with check (owner_id = auth.uid());
create policy "rooms_update_owner" on public.rooms for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "rooms_delete_owner" on public.rooms for delete
  using (owner_id = auth.uid());

-- room_members (inserts happen only via join_room / triggers)
create policy "members_select" on public.room_members for select
  using (public.is_room_member(room_id));
create policy "members_leave" on public.room_members for delete
  using (user_id = auth.uid() and role <> 'owner');

-- timers: read-only for members (writes via service role in API route)
create policy "timers_select" on public.room_timers for select
  using (public.is_room_member(room_id));

-- sessions: members read; writes via API (service role)
create policy "sessions_select" on public.sessions for select
  using (public.is_room_member(room_id));

-- transcripts / reports / flashcards: members read
create policy "transcripts_select" on public.transcript_segments for select
  using (public.is_room_member(room_id));
create policy "reports_select" on public.session_reports for select
  using (public.is_room_member(room_id));
create policy "flashcards_select" on public.flashcards for select
  using (public.is_room_member(room_id));

-- card progress: strictly personal, and only for cards in rooms you belong to
create policy "progress_select" on public.card_progress for select
  using (user_id = auth.uid());
create policy "progress_upsert" on public.card_progress for insert
  with check (user_id = auth.uid() and exists (
    select 1 from public.flashcards f
    where f.id = card_id and public.is_room_member(f.room_id)));
create policy "progress_update" on public.card_progress for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- activity: members read; members can insert their own events
create policy "activity_select" on public.activity_events for select
  using (public.is_room_member(room_id));
create policy "activity_insert" on public.activity_events for insert
  with check (user_id = auth.uid() and public.is_room_member(room_id));

-- focus logs: personal read; writes via service role
create policy "focus_select_own" on public.focus_logs for select
  using (user_id = auth.uid());
```

### 6.3 `0003_realtime.sql`

```sql
alter publication supabase_realtime add table
  public.room_timers, public.activity_events, public.sessions, public.session_reports;
```

### 6.4 Security notes
- The **service role key** is used only in server code (`lib/supabase/admin.ts`, API routes, collab server). Never import it in a client component.
- Every API route calls `requireMember(roomId)` (`lib/auth/requireMember.ts`) which reads the user from the Supabase session cookie, checks `room_members`, and returns 401/403 otherwise.
- **Audio is never written to disk or storage.** Chunks are transcribed in memory and discarded.

---

## 7. Supabase Client Setup (apps/web)

Use `@supabase/ssr`.

- `lib/supabase/client.ts`: `createBrowserClient(url, anonKey)`
- `lib/supabase/server.ts`: `createServerClient` using Next `cookies()` (async in Next 15)
- `lib/supabase/admin.ts`: `createClient(url, serviceRoleKey, { auth: { persistSession: false } })`, marked `import 'server-only'`
- `middleware.ts`: refresh the session on every request. Redirect unauthenticated users hitting `/dashboard`, `/room/*`, `/study`, or `/report/*` to `/login?next=...`. `/r/[slug]` is public but shows a sign-in or "continue as guest" gate (anonymous sign-in via `supabase.auth.signInAnonymously()`), then calls `rpc('join_room', { p_slug })`, then redirects to `/room/{id}`.

**Auth UX:** email magic link plus Google plus "Continue as guest". After sign-in, prompt once for `display_name` (updates `profiles`).

---

## 8. Feature Specifications

### 8.1 Rooms & Presence

- **Create room** (`POST /api/rooms`, body: `{ name, focusSeconds?, breakSeconds?, focusMode? }`). Insert with the user's client (RLS enforces the owner). Return `{ id, slug }`. Invite link: `${APP_URL}/r/${slug}` with a copy button.
- **Presence**: Supabase Realtime Presence on channel `room:${roomId}`. Track payload: `{ userId, name, color, status: 'focusing'|'break'|'idle', micOn: boolean, joinedAt }`. Render `PresenceStack` (avatars, with a pulsing ring when speaking) in the top bar.
- **Live cursors** for the whiteboard come from tldraw presence via Yjs awareness; for notes, from Tiptap collaboration-cursor. Both use the user's `name` and `color` from `profiles`.
- **Activity feed** (sidebar): subscribe to `postgres_changes` INSERT on `activity_events` filtered by `room_id`. Initial load: last 50 events. Events are inserted by API routes (timer, sessions) and by the client for `joined`/`left`.

### 8.2 Collaboration (Yjs)

**Collab server (`apps/collab`)**: Hocuspocus.

Document names: `${roomId}:notes` and `${roomId}:board`.

```ts
// apps/collab/src/index.ts
import { Server } from '@hocuspocus/server';
import { Database } from '@hocuspocus/extension-database';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } });

const server = Server.configure({
  port: Number(process.env.COLLAB_PORT ?? 1234),
  debounce: 2000,
  maxDebounce: 10000,

  // `token` = the user's Supabase access token, passed from the client provider
  async onAuthenticate({ token, documentName }) {
    const [roomId] = documentName.split(':');
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) throw new Error('unauthorized');
    const { data } = await supabase.from('room_members')
      .select('user_id').eq('room_id', roomId).eq('user_id', user.id).maybeSingle();
    if (!data) throw new Error('forbidden');
    return { user: { id: user.id } };
  },

  extensions: [
    new Database({
      fetch: async ({ documentName }) => {
        const [roomId, name] = documentName.split(':');
        const { data } = await supabase.from('room_documents')
          .select('state').eq('room_id', roomId).eq('name', name).maybeSingle();
        // bytea comes back as '\\x...' hex via PostgREST; decode accordingly
        return data ? decodeBytea(data.state) : null;
      },
      store: async ({ documentName, state }) => {
        const [roomId, name] = documentName.split(':');
        await supabase.from('room_documents').upsert({
          room_id: roomId, name, state: encodeBytea(state), updated_at: new Date().toISOString(),
        });
      },
    }),
  ],
});

server.listen();
```

Implement `decodeBytea` / `encodeBytea` (hex with a `\\x` prefix) in `persistence.ts` and unit-test them round-trip. Add a `GET /health` endpoint and a Dockerfile (node:20-alpine, `pnpm --filter collab build`, `node dist/index.js`).

**Client**: `lib/yjs/useYDoc.ts` creates a `HocuspocusProvider` for each document with `token = session.access_token`, and re-authenticates on token refresh. Expose `status` (connecting / connected / disconnected) and show a small "Reconnecting..." badge. Yjs handles offline edits and merges them on reconnect.

**Notes editor** (`NotesEditor.tsx`): Tiptap with StarterKit (history disabled), `Collaboration` bound to the notes Y.Doc, and `CollaborationCursor` using `{ name, color }`. Toolbar: headings, bold, italic, lists, code, task list, and "Insert today's date".

**Whiteboard** (`Whiteboard.tsx`): tldraw with a Yjs-backed store. Follow tldraw's official Yjs example pattern (`useTldrawYjsStore`): a `TLStore` whose records are mirrored into a `Y.Map` on the board doc, with presence/cursors via the provider's awareness. Dynamically import with `ssr: false`. **Fallback if the tldraw-Yjs binding proves unstable:** implement a simple canvas whiteboard (pen, eraser, rectangle, text, undo) storing strokes in a `Y.Array` and rendering to `<canvas>`; the sync model is the same.

### 8.3 Synced Pomodoro Timer (server-authoritative)

**State** lives in `room_timers`. Only the API route (service role) writes it. Clients subscribe via Realtime (`postgres_changes` UPDATE on `room_timers` where `room_id = X`) and also load the initial row.

**Pure compute function** (`lib/timer/compute.ts`), unit-tested heavily:

```ts
export type TimerRow = {
  phase: 'idle'|'focus'|'break'; status: 'stopped'|'running'|'paused';
  phase_started_at: string|null; phase_duration_seconds: number;
  remaining_at_pause: number|null; cycle: number;
};

export function remainingSeconds(t: TimerRow, serverNowMs: number): number {
  if (t.phase === 'idle' || t.status === 'stopped') return t.phase_duration_seconds;
  if (t.status === 'paused') return t.remaining_at_pause ?? t.phase_duration_seconds;
  const elapsed = (serverNowMs - new Date(t.phase_started_at!).getTime()) / 1000;
  return Math.max(0, Math.ceil(t.phase_duration_seconds - elapsed));
}
```

**Server clock** (`useServerClock`): on mount, call `GET /api/time` (returns `{ now: Date.now() }`) 5 times, measure RTT, keep the offset from the lowest-RTT sample, then re-sync every 60 s. `serverNow = Date.now() + offset`. Render with `requestAnimationFrame` or a 250 ms interval, with no per-second network traffic.

**API**: `POST /api/rooms/[roomId]/timer` with body `{ action, expectedCycle? }`:

| action | effect |
|---|---|
| `start` | phase=`focus`, status=`running`, `phase_started_at=now()`, duration=room.focus_seconds, cycle+1 |
| `pause` | status=`paused`, `remaining_at_pause = remainingSeconds(...)` |
| `resume` | status=`running`, `phase_started_at = now() - (duration - remaining_at_pause)` |
| `skip` | move to next phase (focus to break or break to focus), running, cycle+1 |
| `reset` | phase=`idle`, status=`stopped`, cycle+1 |
| `advance` | **Idempotent auto-advance.** Any client calls this when its local countdown hits 0, with `expectedCycle`. The server only advances if `cycle === expectedCycle` AND the phase has truly expired by server time. Otherwise it no-ops (another client already did it). |

Use a single SQL `update ... where room_id=$1 and cycle=$2 returning *` for atomicity. When a **focus** phase completes (via `advance` or `skip` after >= 60 s elapsed), insert `focus_logs` rows for each member currently present (client sends `presentUserIds` with `advance`; the server intersects with `room_members`). Insert an `activity_events` row for every action.

**UI** (`TimerHud`): large monospaced countdown, circular progress ring, phase label, cycle count, start/pause/skip/reset buttons (visible to all members; v1 is trusting), and a soft chime at phase change (respect a mute setting).

### 8.4 Voice (LiveKit) + Focus Mode

- `POST /api/livekit/token` body `{ roomId }`: `requireMember`, then create `AccessToken(apiKey, apiSecret, { identity: user.id, name: profile.display_name, ttl: '2h' })` with `addGrant({ room: roomId, roomJoin: true, canPublish: true, canSubscribe: true })`, and return `{ token }`.
- `useVoice`: connect with `@livekit/components-react` `<LiveKitRoom audio={false} video={false}>` (the mic is **off by default**; the user clicks to unmute). Show per-participant speaking indicators (`useIsSpeaking`), mute/unmute, an input-device picker, and a connection status badge.
- **Focus mode**: if `room.focus_mode` and timer `phase==='focus' && status==='running'`, force-mute the local mic and disable the unmute button with a tooltip ("Focus block: voice returns in mm:ss"). When the phase becomes `break`, re-enable the button (do **not** auto-unmute). Enforcement is client-side by design (v1); note this in the README.
- Update presence `micOn` and `status` whenever these change.

### 8.5 AI Layer (consent first)

**Consent flow**
1. `rooms.transcription_allowed` must be true (owner toggles in room settings). It defaults to **false**.
2. When a session starts with transcription on, every member sees a blocking `ConsentDialog`: "This session will transcribe discussion for notes and flashcards. Audio is not stored." Options: *Allow* / *Join without transcription*.
3. A visible red-dot "Transcribing" badge is shown while recording. Members who declined never have audio sent. Provide a one-click "Stop my transcription".

**Capture**
- Only record during **break** phases and when no focus block is running (this saves cost and matches "discussion" time). Use `MediaRecorder` on the user's own mic track, with 30-second chunks (`audio/webm;codecs=opus`).
- Each chunk: `POST /api/sessions/[sessionId]/transcribe` (multipart: `audio`, `offsetSeconds`). The server: `requireMember`, checks the session is active and `transcription_on`, enforces a max 5 MB per chunk and a rate limit (e.g. 4 requests/min/user), sends the audio to the transcription API **in memory**, drops silent or empty results, and inserts a `transcript_segments` row with `speaker_id` = the user.

**Finalize** (`POST /api/sessions/[sessionId]/end`)
1. Any member can end the session. Set `ended_at`, insert a `session_ended` activity event.
2. Create a `session_reports` row (`status='processing'`).
3. Build the context: ordered transcript (with speaker names), the notes document's plain text (from the Yjs state, converted server-side using `yjs` + `prosemirror` to text, or by fetching text the client sends on end), and a list of whiteboard text labels.
4. Call the LLM (`lib/ai/report.ts`) requesting **strict JSON**, validated with Zod. On a parse failure, retry once with the validation error appended. Insert the flashcards, then set `status='ready'`. On any error, set `status='failed'` with `error`.
5. Set `export const maxDuration = 60` on this route. If the transcript is huge, chunk it, summarize the chunks, then merge ("map-reduce").
6. The client `report/[sessionId]` page subscribes to `session_reports` updates (Realtime) and shows a "Generating your report..." state until `ready`.

**Zod schema** (`lib/ai/schema.ts`)

```ts
export const ReportSchema = z.object({
  summary: z.string().min(1).max(2000),
  key_concepts: z.array(z.object({
    name: z.string(), definition: z.string(), related: z.array(z.string()).default([]),
  })).max(25),
  action_items: z.array(z.object({ text: z.string() })).max(15),
  flashcards: z.array(z.object({
    topic: z.string().optional(), front: z.string().min(3), back: z.string().min(1),
  })).max(30),
});
```

**System prompt** (`lib/ai/prompts.ts`)

```
You are a study assistant. You receive (1) a transcript of a study group discussion,
(2) the group's shared notes, and (3) text labels from their whiteboard.
Produce ONLY a JSON object with keys: summary, key_concepts, action_items, flashcards.
Rules:
- Use only information present in the inputs. Do not invent facts.
- summary: 3-6 sentences on what was studied and decided.
- key_concepts: important terms with a one-sentence definition; "related" lists other concept names from your list.
- action_items: concrete follow-ups the group mentioned.
- flashcards: 8-20 atomic Q/A cards (one idea per card), front is a question or cloze-style prompt.
- If the input is too thin for a section, return an empty array for it.
Return no prose and no markdown fences.
```

Strip any ```json fences before `JSON.parse` as a safety net. Wrap all of this in `lib/ai/llm.ts` so the provider can be swapped.

### 8.6 Spaced Repetition (SM-2)

`lib/srs/sm2.ts` (pure, unit-tested):

```ts
export type Grade = 0 | 1 | 2 | 3 | 4 | 5;   // UI maps: Again=1, Hard=3, Good=4, Easy=5

export function sm2(
  p: { ease: number; interval_days: number; repetitions: number }, grade: Grade,
) {
  let { ease, interval_days, repetitions } = p;
  if (grade < 3) {
    repetitions = 0; interval_days = 1;
  } else {
    repetitions += 1;
    interval_days = repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.round(interval_days * ease);
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
  const due_at = new Date(Date.now() + interval_days * 86_400_000).toISOString();
  return { ease, interval_days, repetitions, due_at };
}
```

- `GET` due cards via `supabase.rpc('get_due_cards', { p_limit: 20 })`.
- `POST /api/flashcards/review` body `{ cardId, grade }`: compute with `sm2` from the stored progress (or defaults), then upsert `card_progress` (RLS-checked), and set `last_reviewed_at`.
- `/study` page: a flip-card deck with keyboard shortcuts (Space = flip, 1/2/3/4 = Again/Hard/Good/Easy), a progress bar, and a "due today / learned / total" counter.

### 8.7 Dashboard, Streaks & Heatmap

- `/dashboard`: list of my rooms (name, members count, last session), "Create room" dialog, "Join with code" input, a streak card, and a **focus heatmap** (GitHub-style, last 26 weeks) from `daily_focus`.
- `lib/streaks.ts` (unit-tested): given a sorted list of days with >= 10 min focus, compute `current` and `longest` streaks (UTC days; a streak survives if today has no focus yet but yesterday does).
- Per-room stats in the room sidebar: total focus hours, sessions count, top contributors (from `focus_logs`).

### 8.8 Session Replay

`/room/[roomId]/replay/[sessionId]`: a scrubbable timeline built from `activity_events` for the session (timer actions, joins/leaves, phase changes, note and board edit markers) plus transcript segments positioned by `offset_seconds`. v1 scope: show the event list and transcript synced to a scrubber. Emit coarse `note_edited` / `board_edited` events (debounced to at most once per minute per user) from the client. **Stretch:** store periodic Yjs snapshots to reconstruct the board and notes at a point in time.

---

## 9. Main Room Screen Layout (`/room/[roomId]`)

```
┌──────────────────────────────────────────────────────────────────────┐
│ TopBar: Room name · [invite link] · PresenceStack · Session controls │
├───────────────┬───────────────────────────────────┬──────────────────┤
│ Left rail     │  Center (tabs/split view)         │ Right sidebar    │
│ - TimerHud    │  [ Whiteboard | Notes | Split ]   │ - VoicePanel     │
│ - Focus mode  │                                   │ - ActivityFeed   │
│   toggle      │                                   │ - Members        │
│ - Session     │                                   │                  │
│   stats       │                                   │                  │
└───────────────┴───────────────────────────────────┴──────────────────┘
```

- Resizable panels (`react-resizable-panels`). Persist the layout in `localStorage`.
- Connection badges for Collab / Voice / Realtime in the footer.
- A command palette (`cmdk`, Ctrl/Cmd+K): start/pause timer, switch tabs, copy invite, end session.
- Mobile: tabs stack, with the timer pinned on top.

---

## 10. Design System

- **Theme:** dark-first with a light option. Background `#0a0a0f`, surface `#12121a`, border `rgba(255,255,255,0.08)`, accent indigo `#6366f1` with cyan `#22d3ee` secondary.
- **Type:** Inter for UI, JetBrains Mono for timer and stats.
- **"Engineered" look:** subtle grid background, thin 1px borders, small uppercase mono labels (e.g. `SESSION 02:14:09`, `SYNC: CONNECTED`), glowing focus ring on the active phase, animated phase transitions (Framer Motion), and a live "system status" strip in the footer.
- Accessibility: all controls keyboard-reachable, visible focus rings, `aria-live="polite"` for timer phase changes, and respect `prefers-reduced-motion`.

---

## 11. API Contract Summary

All routes: validate with Zod, return JSON `{ error: string }` with proper status codes (400/401/403/404/429/500), and never leak internals.

| Method & Path | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/time` | none | - | `{ now }` |
| `POST /api/rooms` | user | `{ name, focusSeconds?, breakSeconds?, focusMode? }` | `{ id, slug }` |
| `POST /api/rooms/:id/timer` | member | `{ action, expectedCycle?, presentUserIds? }` | timer row |
| `POST /api/rooms/:id/sessions` | member | `{ transcription: boolean }` | session row |
| `POST /api/sessions/:id/end` | member | `{ notesText?, boardLabels? }` | `{ ok }` |
| `POST /api/sessions/:id/transcribe` | member | multipart audio | `{ ok }` |
| `GET /api/sessions/:id/report` | member | - | report + flashcards |
| `POST /api/livekit/token` | member | `{ roomId }` | `{ token }` |
| `POST /api/flashcards/review` | user | `{ cardId, grade }` | updated progress |
| `POST /api/activity` | member | `{ roomId, type, payload? }` | `{ ok }` |

---

## 12. Testing Requirements

**Unit (Vitest):** `remainingSeconds` (running/paused/expired/idle), the `advance` idempotency logic, `sm2` (grades 0-5, ease floor 1.3, interval progression), `streaks`, bytea encode/decode, and report Zod schema parsing (valid, fenced, malformed).

**Integration:** SQL/RLS tests (Supabase CLI or pgTAP): a non-member cannot select a room, timer, flashcards, or transcript; a member cannot write `room_timers`; a user cannot write another user's `card_progress`; `join_room` works for any authenticated user and is idempotent.

**E2E (Playwright smoke):** two browser contexts join the same room, the timer started in A appears in B within 1 s, text typed in notes in A appears in B, and ending a session shows the report page.

---

## 13. Deployment

1. **Supabase**: run migrations. Confirm RLS is enabled on every table (`select tablename, rowsecurity from pg_tables where schemaname='public';`).
2. **Collab server**: deploy `apps/collab` via Dockerfile to Railway/Fly/Render. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `COLLAB_PORT`. Use a `wss://` URL, and make sure the host supports WebSockets and sticky connections.
3. **Web**: deploy `apps/web` on Vercel. Set all `NEXT_PUBLIC_*` and server vars. Set `NEXT_PUBLIC_COLLAB_WS_URL` to the collab server URL.
4. **Supabase Auth**: add the production URL to the redirect allow-list.
5. **Post-deploy smoke test**: create a room, open the invite link in a private window as a guest, verify timer sync, notes sync, voice connect, then end a session and check the report.
6. Add basic rate limiting on `/api/sessions/*/transcribe` and `/api/livekit/token` (an in-memory limiter is fine for v1; use Upstash Redis if scaling).

---

## 14. Build Phases (execute in order)

### Phase 0: Scaffold
- Create the pnpm monorepo, Next.js app (TS strict, Tailwind, shadcn/ui), the `apps/collab` package, ESLint, Prettier, Vitest, and the `.env.example`/`env.ts` validation.
- **Done when:** `pnpm dev` runs web and collab; `pnpm typecheck` and `pnpm lint` pass.

### Phase 1: Supabase, auth, rooms
- Write and apply migrations 0001 to 0003. Implement the Supabase clients, middleware, login (magic link, Google, guest), profile name prompt, dashboard (list and create rooms), the invite join gate `/r/[slug]`, and presence.
- **Done when:** two users can sign in, one creates a room, the other joins via link, and both see each other in presence. RLS tests pass.

### Phase 2: Synced timer
- Implement the server clock, `remainingSeconds`, the timer API (all actions including idempotent `advance`), Realtime subscription, `TimerHud`, `focus_logs`, and activity events.
- **Done when:** the timer started in one browser shows the same countdown in another (within about 1 s), survives refresh, pause/resume is accurate, and auto-advance happens exactly once with 3 clients open.

### Phase 3: Collaboration
- Build the Hocuspocus server with auth and persistence, `useYDoc`, the Tiptap notes editor with cursors, and the tldraw whiteboard (with fallback if needed).
- **Done when:** edits sync in both directions with live cursors, persist across a full server restart, and recover after a simulated network drop.

### Phase 4: Voice and focus mode
- LiveKit token route, `VoicePanel`, speaking indicators, device picker, and focus-mode auto-mute tied to the timer.
- **Done when:** two browsers hear each other, and the mic is force-muted during a running focus phase and unlockable in break.

### Phase 5: AI layer
- Sessions start/end API, consent dialog, break-only chunked capture, the transcribe route, report generation with Zod validation and retry, the `session_reports` Realtime status, and the report page with summary, concepts, action items, and cards.
- **Done when:** a 5-minute test discussion produces a valid report and saved flashcards; declining consent sends zero audio (verify in the network tab).

### Phase 6: Study mode, streaks, heatmap
- SM-2, the `/study` deck with keyboard shortcuts, dashboard streak and heatmap, and room stats.
- **Done when:** reviewing a card schedules it correctly and it disappears from "due"; the heatmap reflects completed focus blocks.

### Phase 7: Replay, polish, launch
- Replay page (event list plus transcript scrubber), command palette, landing page (hero, a short demo GIF placeholder, features, a "Create a room" CTA), empty/loading/error states, accessibility pass, README with setup and architecture diagram, and the Playwright smoke test.
- Deploy per Section 13.
- **Done when:** the deployed app passes the post-deploy smoke test and the README lets a new developer run everything in under 15 minutes.

---

## 15. Known Risks & Decisions

- **tldraw + Yjs binding** is the most fragile piece. Timebox it; use the fallback canvas if needed.
- **Focus-mode mute is client-enforced.** A determined user could bypass it. Acceptable for v1; document it.
- **Transcription privacy** is a trust issue. Keep consent explicit, audio ephemeral, and the indicator always visible.
- **LLM cost:** transcribe only during breaks, cap the transcript length per report, and use a smaller model for chunk summaries.
- **Hocuspocus persistence** stores full document state on each debounced save. If rooms get large, add periodic compaction and snapshot cleanup.
- **Time:** never trust client clocks. All phase math derives from server timestamps plus the measured offset.

---

## 16. Definition of Done (whole project)

- All Phase 0-7 acceptance criteria met
- Typecheck, lint, unit, RLS, and e2e tests pass in CI
- No secret in the repo; the service role key is only in server environments
- RLS enabled on all public tables; verified by test
- README documents setup, architecture, env vars, and the known limitations in Section 15
