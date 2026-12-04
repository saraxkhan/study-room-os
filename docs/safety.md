# Trust & Safety Guidelines

## Room Visibility & Access Control

- **`private`**: Only the owner and users with an explicit `room_invites` row can join via `join_room`.
- **`friends`**: Only accepted friends of the room owner (or explicitly invited users) can join.
- **`link`**: Anyone with the 16-character random invite link `/r/<slug>` can join (unless banned or blocked).
- Room owners can rotate invite links at any time (`POST /api/rooms/:id/rotate-invite`), invalidating previous links.

## Blocking, Removing & Banning

- **Block a user** (`POST /api/friends/block`):
  - Hides profiles and presence in both directions (`profiles_select`, `presence_select_friends` RLS).
  - Prevents friend requests, handle search visibility, and room invites.
  - Enforced in `join_room` and `resolve_room_slug` if blocked by the room owner.
- **Remove member** (`DELETE /api/rooms/:id/members/:userId`): Removes a non-owner member from the room.
- **Ban member** (`POST /api/rooms/:id/ban`): Removes the member and inserts into `room_bans`, blocking future joins via `join_room`.

## Abuse Reporting & Input Guards

- Handles (`@username`) and room names are validated against length bounds, character allowlists, reserved words, and an abuse/profanity denylist (`apps/web/lib/safety/moderation.ts`).
- Members can report abusive users or chat messages (`POST /api/reports`). Room owners can inspect reports for their rooms and soft-delete any message in their room (`DELETE /api/rooms/:id/messages/:messageId`).
- Rate limits apply to friend requests, room invites, chat messages, room creation, join attempts, transcription chunks, and abuse reports.
