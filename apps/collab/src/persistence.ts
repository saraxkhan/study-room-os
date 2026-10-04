/**
 * Postgres `bytea` <-> Uint8Array helpers.
 *
 * PostgREST returns bytea columns as hex strings prefixed with `\x`
 * (e.g. `\x0102ff`) and accepts the same format on insert/upsert.
 */

const PREFIX = '\\x';

export function encodeBytea(data: Uint8Array): string {
  return PREFIX + Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('hex');
}

export function decodeBytea(value: string | null | undefined): Uint8Array | null {
  if (value == null) return null;
  const hex = value.startsWith(PREFIX) ? value.slice(PREFIX.length) : value;
  if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) {
    throw new Error('invalid bytea hex string');
  }
  return new Uint8Array(Buffer.from(hex, 'hex'));
}

/** Document names look like `${roomId}:notes` or `${roomId}:board`. */
export type DocName = 'notes' | 'board';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseDocumentName(documentName: string): { roomId: string; name: DocName } {
  const [roomId, name, ...rest] = documentName.split(':');
  if (!roomId || !UUID_RE.test(roomId) || rest.length > 0) {
    throw new Error('invalid document name');
  }
  if (name !== 'notes' && name !== 'board') {
    throw new Error('invalid document name');
  }
  return { roomId, name };
}
