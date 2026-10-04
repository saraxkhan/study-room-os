import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockInsert = vi.fn().mockResolvedValue({});
const mockUpdate = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { room_id: 'room1', transcription_on: true } }) }) });
const mockRequireMember = vi.fn().mockResolvedValue({ user: { id: 'user1' } });

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: vi.fn().mockResolvedValue({ data: { room_id: 'room1', transcription_on: true } })
        })
      }),
      insert: mockInsert
    })
  })
}));

vi.mock('@/lib/auth/requireMember', () => ({
  requireMember: () => mockRequireMember()
}));

vi.mock('@/lib/env.server', () => ({
  serverEnv: {
    OPENAI_API_KEY: 'test-key',
    TRANSCRIBE_MODEL: 'whisper-1',
    AI_MODEL: 'test-model',
    GEMINI_API_KEY: 'test-gemini'
  }
}));

vi.mock('server-only', () => ({}));

import { POST } from '../../app/api/sessions/[sessionId]/transcribe/route';

describe('Transcription - OpenAI integration', () => {
  beforeEach(() => {
    mockInsert.mockClear();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ text: 'mocked transcription text' })
    }) as any;
  });

  it('passes the correct MIME type and offset format to OpenAI', async () => {
    const formData = new FormData();
    const audioBlob = new Blob(['dummy audio content'], { type: 'audio/webm;codecs=opus' });
    formData.append('audio', audioBlob, 'audio.webm');
    formData.append('offsetSeconds', '15');

    const req = new NextRequest('http://localhost/api', {
      method: 'POST',
      body: formData
    });

    const res = await POST(req as any, { params: Promise.resolve({ sessionId: 'session1' }) } as any);
    const json = await res.json();
    expect(json.text).toBe('mocked transcription text');

    // Assert that fetch was called with the correct URL and FormData
    expect(global.fetch).toHaveBeenCalledWith('https://api.openai.com/v1/audio/transcriptions', expect.any(Object));
    
    const fetchCallArgs = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    expect(fetchCallArgs.method).toBe('POST');
    expect(fetchCallArgs.headers).toEqual({ 'Authorization': 'Bearer test-key' });
    
    const body = fetchCallArgs.body as FormData;
    expect(body.get('model')).toBe('whisper-1');
    expect(body.get('response_format')).toBe('json');
    
    const file = body.get('file') as File;
    expect(file).toBeDefined();
    expect(file.type).toBe('audio/webm;codecs=opus');
    expect(file.name).toBe('audio.webm');

    // Assert that the offset was inserted into the database
    expect(mockInsert).toHaveBeenCalled();
    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({
      offset_seconds: 15,
      text: 'mocked transcription text'
    }));
  });

  it('drops short transcription results (< 3 chars)', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ text: 'hi' })
    }) as any;

    const formData = new FormData();
    formData.append('audio', new Blob(['dummy audio content'], { type: 'audio/webm' }), 'audio.webm');
    
    const req = new NextRequest('http://localhost/api', { method: 'POST', body: formData });
    await POST(req as any, { params: Promise.resolve({ sessionId: 'session1' }) } as any);
    
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('derives correct extension for mp4', async () => {
    const formData = new FormData();
    formData.append('audio', new Blob(['dummy audio content'], { type: 'audio/mp4' }), 'audio.mp4');
    
    const req = new NextRequest('http://localhost/api', { method: 'POST', body: formData });
    await POST(req as any, { params: Promise.resolve({ sessionId: 'session1' }) } as any);
    
    const fetchCallArgs = vi.mocked(global.fetch).mock.calls[0][1] as RequestInit;
    const body = fetchCallArgs.body as FormData;
    const file = body.get('file') as File;
    expect(file.name).toBe('audio.mp4');
  });
});
