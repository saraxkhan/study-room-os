import { NextResponse } from 'next/server';
import { badRequest, route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { rateLimit } from '@/lib/rateLimit';

const ALLOWED_MIME = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 10 * 1024 * 1024;

type Ctx = { params: Promise<{ roomId: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { roomId } = await params;
  const { supabase } = await requireMember(roomId);

  const { data: files, error } = await supabase
    .from('room_files')
    .select('*')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;

  const withUrls = await Promise.all(
    (files ?? []).map(async (f) => {
      const { data: signed } = await supabase.storage
        .from('room-files')
        .createSignedUrl(f.storage_path, 3600);
      return {
        ...f,
        signedUrl: signed?.signedUrl ?? null,
      };
    }),
  );

  return NextResponse.json({ files: withUrls });
});

export const POST = route<Ctx>(async (req, { params }) => {
  const { roomId } = await params;
  const { user, supabase } = await requireMember(roomId);
  await rateLimit(`file_upload:${user.id}`, 10, 60_000);

  const formData = await req.formData();
  const file = formData.get('file') as File | null;
  if (!file) throw badRequest('No file provided');
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'File must be between 1 byte and 10 MB' }, { status: 413 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    throw badRequest('Only PDF, PNG, JPEG, and WebP files are allowed');
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'material';
  const storagePath = `${roomId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from('room-files')
    .upload(storagePath, file, { contentType: file.type, upsert: false });
  if (uploadErr) throw uploadErr;

  const { data: row, error: insertErr } = await supabase
    .from('room_files')
    .insert({
      room_id: roomId,
      uploaded_by: user.id,
      file_name: file.name.slice(0, 200),
      storage_path: storagePath,
      mime_type: file.type,
      size_bytes: file.size,
    })
    .select('*')
    .single();

  if (insertErr) {
    await supabase.storage.from('room-files').remove([storagePath]);
    throw insertErr;
  }

  const { data: signed } = await supabase.storage
    .from('room-files')
    .createSignedUrl(storagePath, 3600);

  return NextResponse.json({ ...row, signedUrl: signed?.signedUrl ?? null }, { status: 201 });
});
