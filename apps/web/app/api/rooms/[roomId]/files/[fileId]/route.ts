import { NextResponse } from 'next/server';
import { badRequest, notFound, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';

type Ctx = { params: Promise<{ roomId: string; fileId: string }> };

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const { roomId, fileId } = await params;
  if (!uuid.safeParse(fileId).success) throw badRequest('Invalid file id');

  const { supabase } = await requireMember(roomId);
  const { data: file } = await supabase
    .from('room_files')
    .select('id, storage_path')
    .eq('id', fileId)
    .eq('room_id', roomId)
    .maybeSingle();

  if (!file) throw notFound('File not found');

  const { error: delErr } = await supabase.from('room_files').delete().eq('id', fileId);
  if (delErr) throw delErr;

  await supabase.storage.from('room-files').remove([file.storage_path]);
  return NextResponse.json({ ok: true });
});
