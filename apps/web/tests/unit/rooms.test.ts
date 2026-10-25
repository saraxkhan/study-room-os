import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockInsert = vi.fn();
const mockUpsert = vi.fn();
let mockUser: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null = {
  id: 'user-123',
  email: 'test@example.com',
};

vi.mock('@/lib/auth/requireMember', async () => {
  const { unauthorized } = await import('@/lib/api');
  return {
    requireUser: vi.fn().mockImplementation(async () => {
      if (!mockUser) throw unauthorized();
      return {
        user: mockUser,
        supabase: {
          from: (table: string) => {
            if (table === 'rooms') {
              return {
                insert: (...args: unknown[]) => {
                  mockInsert(...args);
                  return {
                    select: () => ({
                      single: vi.fn().mockResolvedValue({
                        data: { id: 'room-123', slug: 'slug-abc-123' },
                        error: null,
                      }),
                    }),
                  };
                },
              };
            }
            return {};
          },
        },
      };
    }),
  };
});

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

import { POST } from '../../app/api/rooms/route';

describe('POST /api/rooms', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: 'user-123', email: 'test@example.com' };
  });

  it('returns 401 when there is no authenticated session', async () => {
    mockUser = null;

    const req = new NextRequest('http://localhost:3000/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Calculus Study Group' }),
    });

    const res = await POST(req, {} as never);
    expect(res.status).toBe(401);

    const json = await res.json();
    expect(json.error).toBe('Not signed in');
  });

  it('returns 400 when name is invalid or missing', async () => {
    // Empty name
    const req1 = new NextRequest('http://localhost:3000/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '   ' }),
    });

    const res1 = await POST(req1, {} as never);
    expect(res1.status).toBe(400);

    // Name exceeding 80 characters
    const req2 = new NextRequest('http://localhost:3000/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A'.repeat(81) }),
    });

    const res2 = await POST(req2, {} as never);
    expect(res2.status).toBe(400);
  });

  it('returns 201 with id and slug on success', async () => {
    const req = new NextRequest('http://localhost:3000/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Physics Study Room',
        focusSeconds: 1800,
        breakSeconds: 300,
      }),
    });

    const res = await POST(req, {} as never);
    expect(res.status).toBe(201);

    const json = await res.json();
    expect(json).toEqual({
      id: 'room-123',
      slug: 'slug-abc-123',
    });

    // Verify admin upserted profile for the user
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'user-123',
        display_name: 'test',
      }),
      expect.objectContaining({ onConflict: 'id', ignoreDuplicates: true }),
    );

    // Verify insert used user's id as owner_id
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Physics Study Room',
        owner_id: 'user-123',
        focus_seconds: 1800,
        break_seconds: 300,
        focus_mode: true,
      }),
    );
  });
});
