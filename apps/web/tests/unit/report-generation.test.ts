import { describe, it, expect, vi } from 'vitest';
import { NextRequest } from 'next/server';

// Mock genai
vi.mock('@google/genai', () => {
  return {
    GoogleGenAI: vi.fn().mockImplementation(() => {
      return {
        models: {
          generateContent: vi.fn().mockRejectedValue({ status: 404, message: 'Model not found' })
        }
      };
    })
  };
});

// Mock supabase admin client
const mockUpdate = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({}) });
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      update: mockUpdate
    })
  })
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
import { POST } from '../../app/api/sessions/[sessionId]/report/generate/route';

describe('Report Generation - Model Not Found', () => {
  it('marks report as failed on 404 model deprecation', async () => {
    const req = new NextRequest('http://localhost/api', {
      method: 'POST',
      headers: {
        'authorization': `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`
      },
      body: JSON.stringify({ notesText: 'test' })
    });

    await POST(req as any, { params: Promise.resolve({ sessionId: '123' }) } as any);

    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({
      status: 'failed',
      error: 'AI Model deprecated or not found (404)'
    }));
  });
});
