const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'api',
  'auth',
  'dashboard',
  'login',
  'moderator',
  'root',
  'settings',
  'study',
  'support',
  'system',
]);

// Basic abuse/profanity denylist for handles and room names
const BLOCKED_TERMS = [
  'nigger',
  'faggot',
  'kike',
  'retard',
  'hitler',
  'nazi',
  'kill_yourself',
  'kys',
];

export const HANDLE_REGEX = /^[a-z0-9_]{3,24}$/;

export function containsAbusiveTerm(text: string): boolean {
  const normalized = text.toLowerCase().replace(/[^a-z0-9_]/g, '');
  return BLOCKED_TERMS.some((term) => normalized.includes(term.replace(/_/g, '')));
}

export function validateHandle(
  raw: string,
): { ok: true; handle: string } | { ok: false; error: string } {
  const handle = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!HANDLE_REGEX.test(handle)) {
    return {
      ok: false,
      error: 'Handle must be 3–24 lowercase letters, numbers, or underscores.',
    };
  }
  if (RESERVED_HANDLES.has(handle)) {
    return { ok: false, error: 'This handle is reserved.' };
  }
  if (containsAbusiveTerm(handle)) {
    return { ok: false, error: 'This handle violates safety guidelines.' };
  }
  return { ok: true, handle };
}

export function validateRoomName(
  raw: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim();
  if (name.length < 1 || name.length > 80) {
    return { ok: false, error: 'Room name must be 1–80 characters.' };
  }
  if (containsAbusiveTerm(name)) {
    return { ok: false, error: 'Room name violates safety guidelines.' };
  }
  return { ok: true, name };
}

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
