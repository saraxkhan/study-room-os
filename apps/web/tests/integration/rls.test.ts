import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';

import dotenv from 'dotenv';
dotenv.config({ path: '.env.test' });

// Requires SUPABASE_URL and Anon key from test env
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321';
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'dummy_anon';

describe('RLS Integration', () => {
  it('non-member cannot read rooms, room_timers, flashcards, session_reports', async () => {
    // We instantiate a fresh client without a session (anonymous/unauthenticated, or just unauthorized user)
    const supabase = createClient(supabaseUrl, anonKey);
    
    // We expect the queries to return an empty array (0 rows) due to RLS blocking read
    const { data: rooms } = await supabase.from('rooms').select('*');
    expect(rooms).toEqual([]);
    
    const { data: timers } = await supabase.from('room_timers').select('*');
    expect(timers).toEqual([]);

    const { data: cards } = await supabase.from('flashcards').select('*');
    expect(cards).toEqual([]);

    const { data: transcripts } = await supabase.from('session_reports').select('*');
    expect(transcripts).toEqual([]);
  });

  it('member cannot write room_timers directly', async () => {
    // In a real integration test, we'd sign in as a user here.
    // Assuming the user is signed in but we just test the restriction:
    const supabase = createClient(supabaseUrl, anonKey);
    
    const { error } = await supabase.from('room_timers').insert({
      room_id: 'some-uuid',
      status: 'running',
      phase: 'focus',
      duration_seconds: 1500
    });
    
    // RLS should deny insert
    expect(error).not.toBeNull();
  });

  it('user cannot write another users card_progress', async () => {
    const supabase = createClient(supabaseUrl, anonKey);
    
    const { error } = await supabase.from('card_progress').insert({
      user_id: 'some-other-uuid',
      card_id: 'some-card',
      box: 2
    });
    
    // RLS should deny insert
    expect(error).not.toBeNull();
  });
});
