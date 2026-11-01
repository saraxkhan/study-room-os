import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockRpc = vi.fn();
const mockUpsert = vi.fn();
let mockUser: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null = {
  id: 'user-456',
  email: 'guest@example.com',
};

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockImplementation(async () => ({
    auth: {
      getUser: vi.fn().mockImplementation(async () => ({
        data: { user: mockUser },
        error: null,
      })),
    },
    rpc: (...args: unknown[]) => {
      mockRpc(...args);
      return Promise.resolve({
        data: 'room-id-abc',
        error: null,
      });
    },
  })),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      upsert: mockUpsert.mockResolvedValue({ data: null, error: null }),
    }),
  }),
}));

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn(),
}));

vi.mock('server-only', () => ({}));

import { POST } from '../../app/api/rooms/join/route';

function makeReq(body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/rooms/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/rooms/join', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: 'user-456', email: 'guest@example.com' };
    // Reset mockRpc to return success by default
    mockRpc.mockReset();
  });

  it('returns 401 when there is no authenticated session', async () => {
    mockUser = null;

    const res = await POST(makeReq({ slug: 'abc-123' }), {} as never);
    expect(res.status).toBe(401);

    const json = await res.json();
    expect(json.error).toBe('Not signed in');
  });

  it('returns 400 when slug is missing or empty', async () => {
    const res1 = await POST(makeReq({ slug: '' }), {} as never);
    expect(res1.status).toBe(400);

    const res2 = await POST(makeReq({}), {} as never);
    expect(res2.status).toBe(400);
  });

  it('returns 500 when signInAnonymously failed upstream (join_room RPC error)', async () => {
    // Simulate the RPC returning an error (e.g. "not authenticated")
    const { createClient } = await import('@/lib/supabase/server');
    vi.mocked(createClient).mockResolvedValueOnce({
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: mockUser }, error: null }),
      },
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'not authenticated', code: '42501' },
      }),
    } as never);

    const res = await POST(makeReq({ slug: 'abc-123' }), {} as never);
    // The route wrapper catches thrown Supabase errors as 500
    expect(res.status).toBe(500);
  });

  it('returns 200 with room id on success', async () => {
    const res = await POST(makeReq({ slug: 'study-room-xyz' }), {} as never);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json).toEqual({ id: 'room-id-abc' });

    // Verify profiles row was upserted for the user
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'user-456',
        display_name: 'guest',
      }),
      expect.objectContaining({ onConflict: 'id', ignoreDuplicates: true }),
    );

    // Verify join_room was called with the slug
    expect(mockRpc).toHaveBeenCalledWith('join_room', { p_slug: 'study-room-xyz' });
  });
});
