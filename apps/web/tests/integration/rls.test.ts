import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import type { Database } from '@/lib/supabase/types';

// Load .env.test if present
if (existsSync('.env.test')) {
  const content = readFileSync('.env.test', 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [key, ...vals] = trimmed.split('=');
    if (key && !process.env[key.trim()]) {
      process.env[key.trim()] = vals
        .join('=')
        .trim()
        .replace(/^["']|["']$/g, '');
    }
  }
}

const supabaseUrl = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const isDbAvailable = Boolean(supabaseUrl && anonKey && serviceKey);

function makeAnonClient(): SupabaseClient<Database> {
  return createClient<Database>(supabaseUrl!, anonKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe.skipIf(!isDbAvailable)('RLS Integration (All Tables)', () => {
  let admin: SupabaseClient<Database>;
  let clientA: SupabaseClient<Database>;
  let clientB: SupabaseClient<Database>;
  let userAId = '';
  let userBId = '';
  let roomId = '';
  let roomSlug = '';
  let sessionId = '';
  let cardId = '';

  beforeAll(async () => {
    admin = createClient<Database>(supabaseUrl!, serviceKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const suffix = Date.now();
    const emailA = `rls-a-${suffix}@example.com`;
    const emailB = `rls-b-${suffix}@example.com`;
    const password = `Pass-${suffix}-!Aa1`;

    const resA = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });
    const resB = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });
    if (resA.error || !resA.data.user || resB.error || !resB.data.user) {
      throw new Error('Failed to create RLS test users');
    }
    userAId = resA.data.user.id;
    userBId = resB.data.user.id;

    clientA = makeAnonClient();
    clientB = makeAnonClient();
    await clientA.auth.signInWithPassword({ email: emailA, password });
    await clientB.auth.signInWithPassword({ email: emailB, password });

    // User A creates a room (RLS rooms_insert enforces owner_id = auth.uid())
    const { data: room, error: roomErr } = await clientA
      .from('rooms')
      .insert({ name: `RLS Room ${suffix}`, owner_id: userAId })
      .select('*')
      .single();
    if (roomErr || !room) throw roomErr ?? new Error('Room creation failed');
    roomId = room.id;
    roomSlug = room.slug;

    // Seed privileged rows via service role (sessions, room_documents, transcript_segments,
    // session_reports, flashcards, focus_logs)
    const { data: session } = await admin
      .from('sessions')
      .insert({ room_id: roomId, started_by: userAId, transcription_on: true })
      .select('*')
      .single();
    sessionId = session!.id;

    await admin.from('room_documents').insert({
      room_id: roomId,
      name: 'notes',
      state: '\\x010203',
    });

    await admin.from('transcript_segments').insert({
      session_id: sessionId,
      room_id: roomId,
      speaker_id: userAId,
      text: 'Private transcript line',
      offset_seconds: 5,
    });

    await admin.from('session_reports').insert({
      session_id: sessionId,
      room_id: roomId,
      status: 'ready',
      summary: 'Private summary',
    });

    const { data: card } = await admin
      .from('flashcards')
      .insert({
        room_id: roomId,
        session_id: sessionId,
        topic: 'RLS',
        front: 'What is RLS?',
        back: 'Row Level Security',
      })
      .select('*')
      .single();
    cardId = card!.id;

    await admin.from('focus_logs').insert({
      user_id: userAId,
      room_id: roomId,
      session_id: sessionId,
      focus_seconds: 1500,
    });
  });

  afterAll(async () => {
    if (!admin) return;
    if (roomId) await admin.from('rooms').delete().eq('id', roomId);
    if (userAId) await admin.auth.admin.deleteUser(userAId);
    if (userBId) await admin.auth.admin.deleteUser(userBId);
  });

  it('blocks unauthenticated and non-member reads across all room tables', async () => {
    const anon = makeAnonClient();
    for (const c of [anon, clientB]) {
      const [rooms, members, timers, sessions, transcripts, reports, cards, activity] =
        await Promise.all([
          c.from('rooms').select('*').eq('id', roomId),
          c.from('room_members').select('*').eq('room_id', roomId),
          c.from('room_timers').select('*').eq('room_id', roomId),
          c.from('sessions').select('*').eq('room_id', roomId),
          c.from('transcript_segments').select('*').eq('room_id', roomId),
          c.from('session_reports').select('*').eq('room_id', roomId),
          c.from('flashcards').select('*').eq('room_id', roomId),
          c.from('activity_events').select('*').eq('room_id', roomId),
        ]);

      expect(rooms.data).toEqual([]);
      expect(members.data).toEqual([]);
      expect(timers.data).toEqual([]);
      expect(sessions.data).toEqual([]);
      expect(transcripts.data).toEqual([]);
      expect(reports.data).toEqual([]);
      expect(cards.data).toEqual([]);
      expect(activity.data).toEqual([]);
    }

    // Non-member B cannot read User A's profile or focus logs
    const { data: profileA } = await clientB.from('profiles').select('*').eq('id', userAId);
    expect(profileA).toEqual([]);
    const { data: focusA } = await clientB.from('focus_logs').select('*').eq('user_id', userAId);
    expect(focusA).toEqual([]);
    const { data: dailyA } = await clientB.from('daily_focus').select('*').eq('user_id', userAId);
    expect(dailyA).toEqual([]);
  });

  it('keeps room_documents service-role-only even for the room owner', async () => {
    const { data } = await clientA.from('room_documents').select('*').eq('room_id', roomId);
    expect(data).toEqual([]);

    const { error } = await clientA.from('room_documents').upsert({
      room_id: roomId,
      name: 'board',
      state: '\\x00',
    });
    expect(error).not.toBeNull();
  });

  it('blocks direct client writes to server-authoritative tables', async () => {
    const { error: timerErr } = await clientA
      .from('room_timers')
      .update({ status: 'running', phase: 'focus' })
      .eq('room_id', roomId);
    // Update returns 0 rows or RLS error; confirm status remained stopped
    const { data: timerRow } = await clientA
      .from('room_timers')
      .select('status')
      .eq('room_id', roomId)
      .single();
    expect(timerErr || timerRow?.status === 'stopped').toBeTruthy();

    const { error: sessErr } = await clientA
      .from('sessions')
      .insert({ room_id: roomId, started_by: userAId, transcription_on: false });
    expect(sessErr).not.toBeNull();

    const { error: transErr } = await clientA.from('transcript_segments').insert({
      session_id: sessionId,
      room_id: roomId,
      speaker_id: userAId,
      text: 'spoofed',
    });
    expect(transErr).not.toBeNull();

    const { error: repErr } = await clientA
      .from('session_reports')
      .update({ summary: 'hack' })
      .eq('session_id', sessionId);
    const { data: repRow } = await clientA
      .from('session_reports')
      .select('summary')
      .eq('session_id', sessionId)
      .single();
    expect(repErr || repRow?.summary === 'Private summary').toBeTruthy();

    const { error: fcErr } = await clientB.from('flashcards').insert({
      room_id: roomId,
      front: 'x',
      back: 'y',
    });
    expect(fcErr).not.toBeNull();

    const { error: flErr } = await clientA.from('focus_logs').insert({
      user_id: userAId,
      room_id: roomId,
      focus_seconds: 9999,
    });
    expect(flErr).not.toBeNull();
  });

  it('allows resolve_room_slug for anon and idempotent join_room for authenticated users', async () => {
    const anon = makeAnonClient();
    const { data: resolved } = await anon.rpc('resolve_room_slug', { p_slug: roomSlug });
    expect(resolved).toBe(roomId);

    const { error: anonJoinErr } = await anon.rpc('join_room', { p_slug: roomSlug });
    expect(anonJoinErr).not.toBeNull();

    // User B joins twice idempotently
    const { data: joined1, error: err1 } = await clientB.rpc('join_room', { p_slug: roomSlug });
    const { data: joined2, error: err2 } = await clientB.rpc('join_room', { p_slug: roomSlug });
    expect(err1).toBeNull();
    expect(err2).toBeNull();
    expect(joined1).toBe(roomId);
    expect(joined2).toBe(roomId);
  });

  it('allows members to read room data, write own card_progress & activity_events, and blocks spoofing', async () => {
    // Now user B is a member
    const { data: cards } = await clientB.from('flashcards').select('id').eq('room_id', roomId);
    expect(cards?.length).toBe(1);

    // User B can see User A's profile since they share a room
    const { data: profiles } = await clientB.from('profiles').select('id').eq('id', userAId);
    expect(profiles?.length).toBe(1);

    // User B can write own card_progress, not User A's
    const { error: ownProgErr } = await clientB.from('card_progress').insert({
      user_id: userBId,
      card_id: cardId,
    });
    expect(ownProgErr).toBeNull();

    const { error: spoofProgErr } = await clientB.from('card_progress').insert({
      user_id: userAId,
      card_id: cardId,
    });
    expect(spoofProgErr).not.toBeNull();

    // User B can insert own activity_event, cannot spoof user_id = userAId
    const { error: ownActErr } = await clientB.from('activity_events').insert({
      room_id: roomId,
      user_id: userBId,
      type: 'joined',
    });
    expect(ownActErr).toBeNull();

    const { error: spoofActErr } = await clientB.from('activity_events').insert({
      room_id: roomId,
      user_id: userAId,
      type: 'joined',
    });
    expect(spoofActErr).not.toBeNull();
  });

  it('allows non-owner member to leave, prevents owner from deleting own owner membership', async () => {
    const { error: ownerLeaveErr } = await clientA
      .from('room_members')
      .delete()
      .eq('room_id', roomId)
      .eq('user_id', userAId);
    const { data: ownerStillThere } = await admin
      .from('room_members')
      .select('role')
      .eq('room_id', roomId)
      .eq('user_id', userAId)
      .maybeSingle();
    expect(ownerLeaveErr || ownerStillThere?.role === 'owner').toBeTruthy();

    const { error: bLeaveErr } = await clientB
      .from('room_members')
      .delete()
      .eq('room_id', roomId)
      .eq('user_id', userBId);
    expect(bLeaveErr).toBeNull();
  });

  it('enforces Phase C visibility, blocking, friends presence, and room_messages RLS', async () => {
    // Create a private room owned by A
    const { data: privRoom } = await clientA
      .from('rooms')
      .insert({ name: 'Private Room', owner_id: userAId, visibility: 'private' })
      .select('*')
      .single();

    // Non-invited user B cannot join private room
    const { error: privErr } = await clientB.rpc('join_room', { p_slug: privRoom!.slug });
    expect(privErr).not.toBeNull();

    // Create a friends-only room owned by A
    const { data: friendsRoom } = await clientA
      .from('rooms')
      .insert({ name: 'Friends Room', owner_id: userAId, visibility: 'friends' })
      .select('*')
      .single();

    // Non-friend user B cannot join friends-only room
    const { error: nonFriendErr } = await clientB.rpc('join_room', { p_slug: friendsRoom!.slug });
    expect(nonFriendErr).not.toBeNull();

    // Non-member B cannot read or insert room_messages in A's room
    const { data: msgsDenied } = await clientB
      .from('room_messages')
      .select('*')
      .eq('room_id', roomId);
    expect(msgsDenied).toEqual([]);

    const { error: msgInsertErr } = await clientB
      .from('room_messages')
      .insert({ room_id: roomId, user_id: userBId, body: 'intruder' });
    expect(msgInsertErr).not.toBeNull();

    // Blocking hides presence & blocks join_room even on link rooms
    await admin.from('friendships').insert({
      requester_id: userAId,
      addressee_id: userBId,
      status: 'blocked',
    });
    const { error: blockedJoinErr } = await clientB.rpc('join_room', { p_slug: roomSlug });
    expect(blockedJoinErr).not.toBeNull();

    const { data: presHidden } = await clientB
      .from('user_presence')
      .select('*')
      .eq('user_id', userAId);
    expect(presHidden).toEqual([]);

    // Cleanup extra rooms & friendship
    await admin
      .from('friendships')
      .delete()
      .eq('requester_id', userAId)
      .eq('addressee_id', userBId);
    if (privRoom) await admin.from('rooms').delete().eq('id', privRoom.id);
    if (friendsRoom) await admin.from('rooms').delete().eq('id', friendsRoom.id);
  });

  it('enforces Phase D RLS on card_reviews, room_files, ai_usage_daily, and search_study_content', async () => {
    // User B (not a member of roomId) cannot read or insert room_files or card_reviews for A
    const { data: filesDenied } = await clientB
      .from('room_files')
      .select('*')
      .eq('room_id', roomId);
    expect(filesDenied).toEqual([]);

    const { error: fileInsertErr } = await clientB.from('room_files').insert({
      room_id: roomId,
      uploaded_by: userBId,
      file_name: 'intruder.pdf',
      storage_path: `${roomId}/intruder.pdf`,
      mime_type: 'application/pdf',
      size_bytes: 123,
    });
    expect(fileInsertErr).not.toBeNull();

    const { error: reviewDeniedErr } = await clientB.from('card_reviews').insert({
      user_id: userBId,
      card_id: cardId,
      grade: 5,
    });
    expect(reviewDeniedErr).not.toBeNull();

    // ai_usage_daily is service-role only
    const { data: usageData } = await clientA.from('ai_usage_daily').select('*');
    expect(usageData).toEqual([]);

    // search_study_content only returns cards in rooms where the caller is a member
    const { data: searchB } = await clientB.rpc('search_study_content', {
      p_query: 'Cell',
      p_limit: 10,
    });
    expect(searchB ?? []).toEqual([]);
  });

  it('enforces Phase E RLS on user_achievements and friends-only opt-in leaderboard', async () => {
    // User B cannot write directly to user_achievements (service role only)
    const { error: achInsertErr } = await clientB
      .from('user_achievements')
      .insert({ user_id: userBId, achievement_id: 'first_session' });
    expect(achInsertErr).not.toBeNull();

    // When user B is NOT opted in, leaderboard RPC returns empty
    const { data: lbEmpty } = await clientB.rpc('get_friends_weekly_leaderboard');
    expect(lbEmpty ?? []).toEqual([]);
  });
});
