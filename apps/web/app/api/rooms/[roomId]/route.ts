import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, forbidden, notFound, parseJson, route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { validateRoomName } from '@/lib/safety/moderation';
import type { Room } from '@/lib/supabase/types';

const PatchBody = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  focusSeconds: z.number().int().min(60).max(7200).optional(),
  breakSeconds: z.number().int().min(60).max(3600).optional(),
  focusMode: z.boolean().optional(),
  transcriptionAllowed: z.boolean().optional(),
  visibility: z.enum(['private', 'friends', 'link']).optional(),
  weeklyGoalMinutes: z.number().int().min(30).max(10080).optional(),
  requireCardApproval: z.boolean().optional(),
  emoji: z.string().trim().min(1).max(8).optional(),
  bannerColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
});

type Ctx = { params: Promise<{ roomId: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { roomId } = await params;
  const { supabase, admin, role } = await requireMember(roomId);

  const [{ data: room }, { data: activeSession }, { data: members }, { data: recentSessions }] =
    await Promise.all([
      supabase.from('rooms').select('*').eq('id', roomId).maybeSingle(),
      supabase
        .from('sessions')
        .select('*')
        .eq('room_id', roomId)
        .is('ended_at', null)
        .maybeSingle(),
      admin
        .from('room_members')
        .select('user_id, role, joined_at, profiles(id, display_name, avatar_url, color)')
        .eq('room_id', roomId)
        .order('joined_at', { ascending: true }),
      supabase
        .from('sessions')
        .select('id, started_at, ended_at, transcription_on')
        .eq('room_id', roomId)
        .not('ended_at', 'is', null)
        .order('started_at', { ascending: false })
        .limit(10),
    ]);

  if (!room) throw notFound('Room not found');

  return NextResponse.json({
    room,
    role,
    activeSession: activeSession ?? null,
    members: members ?? [],
    recentSessions: recentSessions ?? [],
  });
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  const { roomId } = await params;
  const { supabase, admin, role } = await requireMember(roomId);
  if (role !== 'owner') {
    throw forbidden('Only the room owner can update settings');
  }

  const body = await parseJson(req, PatchBody);
  const updates: Partial<Room> = {};
  if (body.name !== undefined) {
    const check = validateRoomName(body.name);
    if (!check.ok) throw badRequest(check.error);
    updates.name = check.name;
  }
  if (body.focusSeconds !== undefined) updates.focus_seconds = body.focusSeconds;
  if (body.breakSeconds !== undefined) updates.break_seconds = body.breakSeconds;
  if (body.focusMode !== undefined) updates.focus_mode = body.focusMode;
  if (body.transcriptionAllowed !== undefined) {
    updates.transcription_allowed = body.transcriptionAllowed;
  }
  if (body.visibility !== undefined) updates.visibility = body.visibility;
  if (body.weeklyGoalMinutes !== undefined) updates.weekly_goal_minutes = body.weeklyGoalMinutes;
  if (body.requireCardApproval !== undefined) {
    updates.require_card_approval = body.requireCardApproval;
  }
  if (body.emoji !== undefined) updates.emoji = body.emoji;
  if (body.bannerColor !== undefined) updates.banner_color = body.bannerColor;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
  }

  const { data: updated, error } = await supabase
    .from('rooms')
    .update(updates)
    .eq('id', roomId)
    .select('*')
    .single();
  if (error) throw error;

  // If timer is idle, keep phase_duration_seconds aligned with new focus_seconds
  if (body.focusSeconds !== undefined) {
    await admin
      .from('room_timers')
      .update({ phase_duration_seconds: body.focusSeconds })
      .eq('room_id', roomId)
      .eq('phase', 'idle')
      .eq('status', 'stopped');
  }

  return NextResponse.json(updated);
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const { roomId } = await params;
  const { supabase, role } = await requireMember(roomId);
  if (role !== 'owner') {
    throw forbidden('Only the room owner can delete this room');
  }

  const { error } = await supabase.from('rooms').delete().eq('id', roomId);
  if (error) throw error;

  return NextResponse.json({ ok: true });
});
