'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { Activity, Columns2, FileText, History, Mic, PenTool, Shield, Users } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { useRoomTimer } from '@/lib/timer/useRoomTimer';
import { useRoomPresence, type PresenceStatus } from '@/lib/rooms/useRoomPresence';
import type { YDocStatus } from '@/lib/yjs/useYDoc';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { TimerHud } from './TimerHud';
import { NotesEditor } from './NotesEditor';
import { Whiteboard } from './Whiteboard';
import { VoicePanel } from './VoicePanel';
import { PresenceList } from './PresenceList';
import { RoomStats } from './RoomStats';
import { ActivityFeed } from './ActivityFeed';
import { TopBar } from './TopBar';
import { RoomSettingsDialog } from './RoomSettingsDialog';
import { CommandPalette } from './CommandPalette';
import { RoomChatPanel } from './RoomChatPanel';
import { SharedTodoPanel } from './SharedTodoPanel';
import { ScheduleDialog } from './ScheduleDialog';
import { MaterialViewer } from './MaterialViewer';
import { AiAssistantPanel } from './AiAssistantPanel';
import { LiveQuizPanel } from './LiveQuizPanel';
import { AmbientSoundPanel } from './AmbientSoundPanel';
import { PresenceHeartbeat } from '@/components/social/PresenceHeartbeat';
import { publicEnv } from '@/lib/env';
import type { Profile, Room, RoomMember, Session } from '@/lib/supabase/types';

type CenterView = 'board' | 'notes' | 'split';
type MobileTab = 'board' | 'notes' | 'voice' | 'activity' | 'members';

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return mobile;
}

export default function RoomLayout({
  initialRoom,
  role,
  profile,
  initialActiveSession,
  latestEndedSessionId,
  capabilities,
}: {
  initialRoom: Room;
  role: RoomMember['role'];
  profile: Profile;
  initialActiveSession: Session | null;
  latestEndedSessionId: string | null;
  capabilities: { voice: boolean; transcription: boolean; reports: boolean };
}) {
  const supabase = createClient();
  const isMobile = useIsMobile();
  const isOwner = role === 'owner';

  const [room, setRoom] = useState<Room>(initialRoom);
  const [activeSession, setActiveSession] = useState<Session | null>(initialActiveSession);
  const [lastEndedId, setLastEndedId] = useState<string | null>(latestEndedSessionId);

  const [centerView, setCenterView] = useState<CenterView>('notes');
  const [mobileTab, setMobileTab] = useState<MobileTab>('notes');

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [startSessionOpen, setStartSessionOpen] = useState(false);
  const [endSessionOpen, setEndSessionOpen] = useState(false);

  const [micOn, setMicOn] = useState(false);
  const [silentMode, setSilentMode] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceConn, setVoiceConn] = useState('connecting');
  const [notesStatus, setNotesStatus] = useState<YDocStatus>('connecting');
  const [boardStatus, setBoardStatus] = useState<YDocStatus>('connecting');

  const notesGetterRef = useRef<() => string>(() => '');
  const boardLabelsGetterRef = useRef<() => string[]>(() => []);
  const presentUserIdsRef = useRef<() => string[]>(() => [profile.id]);

  const timerState = useRoomTimer(room.id, () => presentUserIdsRef.current());

  const presenceStatus: PresenceStatus =
    timerState.timer?.status === 'running'
      ? timerState.timer.phase === 'focus'
        ? 'focusing'
        : timerState.timer.phase === 'break'
          ? 'break'
          : 'idle'
      : 'idle';

  const { members, realtimeConnected, getPresentUserIds, reactions, sendReaction } =
    useRoomPresence({
      roomId: room.id,
      profile,
      status: presenceStatus,
      micOn,
      speaking,
      activeSessionId: activeSession?.id ?? null,
    });

  presentUserIdsRef.current = getPresentUserIds;

  // Realtime sync for room settings & active sessions
  useEffect(() => {
    const channel = supabase
      .channel(`room:${room.id}:meta`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${room.id}` },
        (payload) => {
          if (payload.new) setRoom(payload.new as Room);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const row = payload.new as Session | undefined;
          if (!row?.id) return;
          if (row.ended_at === null) {
            setActiveSession(row);
          } else {
            setActiveSession((prev) => (prev?.id === row.id ? null : prev));
            setLastEndedId(row.id);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [room.id, supabase]);

  const isFocusing =
    room.focus_mode &&
    timerState.timer?.phase === 'focus' &&
    timerState.timer?.status === 'running';

  const handleMicStateChange = useCallback((m: boolean, s: boolean) => {
    setMicOn(m);
    setSpeaking(s);
  }, []);

  const handleToggleFocusMode = async (next: boolean) => {
    if (!isOwner) return;
    setRoom((prev) => ({ ...prev, focus_mode: next }));
    const res = await fetch(`/api/rooms/${room.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ focusMode: next }),
    });
    if (!res.ok) {
      setRoom((prev) => ({ ...prev, focus_mode: !next }));
      toast.error('Failed to update focus mode');
    } else {
      toast.success(next ? 'Focus auto-mute enabled' : 'Focus auto-mute disabled');
    }
  };

  const copyInvite = async () => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : publicEnv.NEXT_PUBLIC_APP_URL;
    const url = `${origin}/r/${room.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Invite link copied');
    } catch {
      toast.error(`Invite link: ${url}`);
    }
  };

  const memberNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.name;
    return map;
  }, [members]);

  const collabConnected = notesStatus === 'connected' && boardStatus === 'connected';
  const collabLabel = collabConnected
    ? 'CONNECTED'
    : notesStatus === 'disconnected' || boardStatus === 'disconnected'
      ? 'RECONNECTING'
      : 'CONNECTING';

  const registerNotesGetter = useCallback((fn: () => string) => {
    notesGetterRef.current = fn;
  }, []);
  const registerBoardGetter = useCallback((fn: () => string[]) => {
    boardLabelsGetterRef.current = fn;
  }, []);

  const workspaceNode = (
    <div className="bg-surface relative flex h-full w-full overflow-hidden">
      <div
        aria-hidden={isMobile ? mobileTab !== 'board' : centerView === 'notes'}
        className={cn(
          isMobile
            ? mobileTab === 'board'
              ? 'relative h-full w-full'
              : 'pointer-events-none invisible absolute inset-0 opacity-0'
            : centerView === 'notes'
              ? 'pointer-events-none invisible absolute inset-0 opacity-0'
              : centerView === 'split'
                ? 'border-border/50 relative h-full w-1/2 border-r'
                : 'relative h-full w-full',
        )}
      >
        <Whiteboard
          roomId={room.id}
          profile={profile}
          activeSessionId={activeSession?.id ?? null}
          onStatusChange={setBoardStatus}
          onRegisterLabelsGetter={registerBoardGetter}
        />
      </div>

      <div
        aria-hidden={isMobile ? mobileTab !== 'notes' : centerView === 'board'}
        className={cn(
          isMobile
            ? mobileTab === 'notes'
              ? 'relative h-full w-full'
              : 'pointer-events-none invisible absolute inset-0 opacity-0'
            : centerView === 'board'
              ? 'pointer-events-none invisible absolute inset-0 opacity-0'
              : centerView === 'split'
                ? 'relative h-full w-1/2'
                : 'relative h-full w-full',
        )}
      >
        <NotesEditor
          roomId={room.id}
          profile={profile}
          activeSessionId={activeSession?.id ?? null}
          onStatusChange={setNotesStatus}
          onRegisterTextGetter={registerNotesGetter}
        />
      </div>
    </div>
  );

  const voiceNode = (
    <VoicePanel
      roomId={room.id}
      timerState={timerState}
      activeSession={activeSession}
      focusMode={room.focus_mode}
      silentMode={silentMode}
      voiceCapable={capabilities.voice}
      transcriptionCapable={capabilities.transcription}
      onMicStateChange={handleMicStateChange}
      onConnectionChange={setVoiceConn}
    />
  );

  return (
    <div className="bg-bg text-fg flex h-dvh flex-col overflow-hidden">
      <PresenceHeartbeat status="studying" roomId={room.id} />
      <TopBar
        room={room}
        isOwner={isOwner}
        currentUserId={profile.id}
        members={members}
        reactions={reactions}
        activeSession={activeSession}
        latestEndedSessionId={lastEndedId}
        transcriptionCapable={capabilities.transcription}
        onSessionStarted={(s) => setActiveSession(s)}
        onSessionEnded={(id) => {
          setActiveSession(null);
          setLastEndedId(id);
        }}
        getNotesText={() => notesGetterRef.current()}
        getBoardLabels={() => boardLabelsGetterRef.current()}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSchedule={() => setScheduleOpen(true)}
        onOpenCommandPalette={() => setCmdOpen(true)}
        startSessionOpen={startSessionOpen}
        onStartSessionOpenChange={setStartSessionOpen}
        endSessionOpen={endSessionOpen}
        onEndSessionOpenChange={setEndSessionOpen}
      />

      {isMobile ? (
        /* ================= MOBILE LAYOUT (< 768px) ================= */
        <div className="flex min-h-0 flex-1 flex-col">
          <TimerHud state={timerState} compact />

          <div className="relative min-h-0 flex-1 overflow-hidden">
            {/* Board / Notes live inside workspaceNode */}
            <div
              className={cn(
                'h-full w-full',
                mobileTab !== 'board' && mobileTab !== 'notes' && 'hidden',
              )}
            >
              {workspaceNode}
            </div>

            {/* Keep VoicePanel mounted so switching tabs never disconnects audio */}
            <div
              className={cn(
                'bg-surface h-full space-y-4 overflow-y-auto p-2',
                mobileTab !== 'voice' && 'hidden',
              )}
            >
              {voiceNode}
              <div className="px-2">
                <AmbientSoundPanel silentMode={silentMode} onSilentModeChange={setSilentMode} />
              </div>
              <div className="mt-4 px-2">
                <RoomStats roomId={room.id} />
              </div>
            </div>

            {mobileTab === 'activity' && (
              <div className="bg-surface h-full space-y-6 overflow-y-auto p-4">
                <SharedTodoPanel roomId={room.id} />
                <RoomChatPanel
                  roomId={room.id}
                  currentUserId={profile.id}
                  isOwner={isOwner}
                  onSendReaction={sendReaction}
                />
                <MaterialViewer roomId={room.id} currentUserId={profile.id} />
                <AiAssistantPanel
                  roomId={room.id}
                  reportsCapable={capabilities.reports}
                  getNotesText={() => notesGetterRef.current()}
                  getBoardLabels={() => boardLabelsGetterRef.current()}
                />
                <LiveQuizPanel
                  roomId={room.id}
                  sessionId={lastEndedId}
                  currentUserId={profile.id}
                  currentUserName={profile.display_name}
                />
                <ActivityFeed roomId={room.id} memberNames={memberNames} />
                {lastEndedId && (
                  <Link
                    href={`/room/${room.id}/replay/${lastEndedId}`}
                    className="text-accent inline-flex items-center gap-2 text-xs hover:underline"
                  >
                    <History className="size-3.5" /> Replay latest session
                  </Link>
                )}
              </div>
            )}

            {mobileTab === 'members' && (
              <div className="bg-surface h-full overflow-y-auto p-4">
                <PresenceList
                  members={members}
                  currentUserId={profile.id}
                  isFocusing={isFocusing}
                />
              </div>
            )}
          </div>

          <nav
            aria-label="Mobile room tabs"
            className="border-border/60 bg-surface grid shrink-0 grid-cols-5 border-t pb-[env(safe-area-inset-bottom)]"
          >
            {(
              [
                { id: 'board', label: 'Board', icon: PenTool },
                { id: 'notes', label: 'Notes', icon: FileText },
                { id: 'voice', label: 'Voice', icon: Mic },
                { id: 'activity', label: 'Activity', icon: Activity },
                { id: 'members', label: 'Members', icon: Users },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = mobileTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMobileTab(item.id)}
                  className={cn(
                    'flex min-h-12 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors',
                    active ? 'text-accent bg-surface-2/60' : 'text-muted',
                  )}
                >
                  <Icon className="size-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      ) : (
        /* ================= DESKTOP 3-PANE RESIZABLE LAYOUT ================= */
        <PanelGroup
          direction="horizontal"
          autoSaveId="study-room-layout"
          className="min-h-0 flex-1"
        >
          {/* Left Rail */}
          <Panel defaultSize={22} minSize={17} maxSize={32} className="bg-surface flex flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <TimerHud state={timerState} />

              <div className="panel flex items-center justify-between gap-2 p-3">
                <div className="flex items-center gap-2">
                  <Shield className="text-accent size-4" />
                  <div>
                    <p className="text-fg text-xs font-medium">Focus Auto-Mute</p>
                    <p className="text-muted text-[11px]">
                      {room.focus_mode ? 'Mutes mics on focus' : 'Open mic allowed'}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={room.focus_mode}
                  onCheckedChange={handleToggleFocusMode}
                  disabled={!isOwner}
                  aria-label="Toggle focus mode"
                />
              </div>

              <RoomStats roomId={room.id} />

              <AmbientSoundPanel silentMode={silentMode} onSilentModeChange={setSilentMode} />

              <SharedTodoPanel roomId={room.id} />

              <MaterialViewer roomId={room.id} currentUserId={profile.id} />

              {lastEndedId && (
                <Link
                  href={`/room/${room.id}/replay/${lastEndedId}`}
                  className="panel text-muted hover:border-accent/40 hover:text-fg flex items-center justify-between px-3.5 py-2.5 text-xs transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <History className="text-accent size-3.5" />
                    Replay latest session
                  </span>
                  <span className="font-mono text-[10px]">OPEN →</span>
                </Link>
              )}
            </div>
          </Panel>

          <PanelResizeHandle className="bg-border/50 hover:bg-accent/60 w-1 transition-colors" />

          {/* Center Workspace */}
          <Panel defaultSize={54} minSize={34} className="bg-surface flex min-w-0 flex-col">
            <div className="border-border/50 flex h-11 shrink-0 items-center justify-between border-b px-3">
              <nav className="flex items-center gap-1" role="tablist" aria-label="Workspace view">
                <button
                  role="tab"
                  aria-selected={centerView === 'board'}
                  onClick={() => setCenterView('board')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    centerView === 'board' ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg',
                  )}
                >
                  <PenTool className="size-3.5" /> Whiteboard
                </button>
                <button
                  role="tab"
                  aria-selected={centerView === 'notes'}
                  onClick={() => setCenterView('notes')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    centerView === 'notes' ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg',
                  )}
                >
                  <FileText className="size-3.5" /> Notes
                </button>
                <button
                  role="tab"
                  aria-selected={centerView === 'split'}
                  onClick={() => setCenterView('split')}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    centerView === 'split' ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg',
                  )}
                >
                  <Columns2 className="size-3.5" /> Split
                </button>
              </nav>
            </div>

            <div className="min-h-0 flex-1 overflow-hidden">{workspaceNode}</div>
          </Panel>

          <PanelResizeHandle className="bg-border/50 hover:bg-accent/60 w-1 transition-colors" />

          {/* Right Sidebar */}
          <Panel defaultSize={24} minSize={18} maxSize={34} className="bg-surface flex flex-col">
            <div className="border-border/50 border-b">{voiceNode}</div>
            <div className="flex-1 space-y-6 overflow-y-auto p-4">
              <PresenceList members={members} currentUserId={profile.id} isFocusing={isFocusing} />
              <RoomChatPanel
                roomId={room.id}
                currentUserId={profile.id}
                isOwner={isOwner}
                onSendReaction={sendReaction}
              />
              <AiAssistantPanel
                roomId={room.id}
                reportsCapable={capabilities.reports}
                getNotesText={() => notesGetterRef.current()}
                getBoardLabels={() => boardLabelsGetterRef.current()}
              />
              <LiveQuizPanel
                roomId={room.id}
                sessionId={lastEndedId}
                currentUserId={profile.id}
                currentUserName={profile.display_name}
              />
              <ActivityFeed roomId={room.id} memberNames={memberNames} />
            </div>
          </Panel>
        </PanelGroup>
      )}

      {/* Footer System Status Strip */}
      <footer className="border-border/60 bg-bg text-muted hidden h-8 shrink-0 items-center justify-between border-t px-4 font-mono text-[10.5px] uppercase tracking-wider md:flex">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span
              className={cn('size-1.5 rounded-full', collabConnected ? 'bg-break' : 'bg-warn')}
            />
            COLLAB: {collabLabel}
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                'size-1.5 rounded-full',
                voiceConn === 'connected' ? 'bg-break' : 'bg-muted',
              )}
            />
            VOICE: {voiceConn.toUpperCase()}
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                'size-1.5 rounded-full',
                realtimeConnected && timerState.realtimeStatus === 'connected'
                  ? 'bg-break'
                  : 'bg-warn',
              )}
            />
            REALTIME: {realtimeConnected ? 'SYNCED' : 'CONNECTING'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {timerState.rtt !== null && <span>CLOCK RTT: {Math.round(timerState.rtt)}MS</span>}
          {activeSession && <Badge tone="accent">SESSION ACTIVE</Badge>}
        </div>
      </footer>

      <RoomSettingsDialog
        room={room}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onRoomUpdated={setRoom}
      />

      <ScheduleDialog
        roomId={room.id}
        roomName={room.name}
        currentUserId={profile.id}
        userTimezone={profile.timezone}
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
      />

      <CommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        timerState={timerState}
        isOwner={isOwner}
        hasActiveSession={Boolean(activeSession)}
        onSwitchView={(view) => {
          setCenterView(view);
          if (view !== 'split') setMobileTab(view);
        }}
        onCopyInvite={copyInvite}
        onStartSession={() => setStartSessionOpen(true)}
        onEndSession={() => setEndSessionOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />
    </div>
  );
}
