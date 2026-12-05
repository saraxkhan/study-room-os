-- Phase G: Hot-query index hardening (activity feed, heatmap, room deck queries)

create index if not exists activity_events_room_created_idx
  on public.activity_events (room_id, created_at desc);

create index if not exists focus_logs_user_day_idx
  on public.focus_logs (user_id, day desc);

create index if not exists flashcards_room_approved_created_idx
  on public.flashcards (room_id, approved, created_at desc);
