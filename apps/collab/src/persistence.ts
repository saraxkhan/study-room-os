import * as Y from 'yjs';

/**
 * Postgres `bytea` <-> Uint8Array helpers.
 *
 * PostgREST returns bytea columns as hex strings prefixed with `\x`
 * (e.g. `\x0102ff`) and accepts the same format on insert/upsert.
 */

const PREFIX = '\\x';

export const DOC_WARN_BYTES = 512 * 1024;
export const DOC_MAX_BYTES = 2 * 1024 * 1024;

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

/**
 * Compacts a raw Yjs state update by merging it through a fresh garbage-collecting Y.Doc.
 */
export function compactYjsState(rawUpdate: Uint8Array): Uint8Array {
  if (rawUpdate.byteLength === 0) return rawUpdate;
  const temp = new Y.Doc({ gc: true });
  Y.applyUpdate(temp, rawUpdate);
  const compacted = Y.encodeStateAsUpdate(temp);
  temp.destroy();
  return compacted;
}

export function checkDocumentSize(byteLength: number): 'ok' | 'warn' | 'critical' {
  if (byteLength >= DOC_MAX_BYTES) return 'critical';
  if (byteLength >= DOC_WARN_BYTES) return 'warn';
  return 'ok';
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
