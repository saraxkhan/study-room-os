import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  checkDocumentSize,
  compactYjsState,
  decodeBytea,
  DOC_MAX_BYTES,
  DOC_WARN_BYTES,
  encodeBytea,
  parseDocumentName,
} from './persistence.js';

describe('bytea codec', () => {
  it('round-trips arbitrary bytes', () => {
    const bytes = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
    const encoded = encodeBytea(bytes);
    expect(encoded).toBe('\\x0001027f80feff');
    expect(Array.from(decodeBytea(encoded)!)).toEqual(Array.from(bytes));
  });

  it('round-trips an empty array', () => {
    expect(encodeBytea(new Uint8Array())).toBe('\\x');
    expect(decodeBytea('\\x')!.length).toBe(0);
  });

  it('round-trips a real Yjs update', () => {
    const doc = new Y.Doc();
    doc.getText('t').insert(0, 'hello study room');
    const update = Y.encodeStateAsUpdate(doc);
    const restored = new Y.Doc();
    Y.applyUpdate(restored, decodeBytea(encodeBytea(update))!);
    expect(restored.getText('t').toString()).toBe('hello study room');
  });

  it('respects subarray offsets', () => {
    const buf = new Uint8Array([9, 9, 1, 2, 9]);
    expect(encodeBytea(buf.subarray(2, 4))).toBe('\\x0102');
  });

  it('returns null for null input and rejects garbage', () => {
    expect(decodeBytea(null)).toBeNull();
    expect(() => decodeBytea('\\xzz')).toThrow();
    expect(() => decodeBytea('\\xabc')).toThrow();
  });
});

describe('parseDocumentName', () => {
  const id = '3f1c2b4a-1111-4222-8333-944455556666';
  it('parses valid names', () => {
    expect(parseDocumentName(`${id}:notes`)).toEqual({ roomId: id, name: 'notes' });
    expect(parseDocumentName(`${id}:board`)).toEqual({ roomId: id, name: 'board' });
  });
  it('rejects invalid names', () => {
    expect(() => parseDocumentName('nope:notes')).toThrow();
    expect(() => parseDocumentName(`${id}:secret`)).toThrow();
    expect(() => parseDocumentName(`${id}:notes:x`)).toThrow();
  });
});

describe('snapshot compaction & size checks', () => {
  it('preserves state and compacts merged updates cleanly', () => {
    const doc = new Y.Doc();
    const txt = doc.getText('notes');
    for (let i = 0; i < 40; i++) {
      txt.insert(txt.length, `line-${i} `);
    }
    txt.delete(0, 50);
    const raw = Y.encodeStateAsUpdate(doc);
    const compacted = compactYjsState(raw);

    const restored = new Y.Doc();
    Y.applyUpdate(restored, compacted);
    expect(restored.getText('notes').toString()).toBe(txt.toString());
    expect(compacted.byteLength).toBeLessThanOrEqual(raw.byteLength);
  });

  it('flags document size thresholds accurately', () => {
    expect(checkDocumentSize(1024)).toBe('ok');
    expect(checkDocumentSize(DOC_WARN_BYTES)).toBe('warn');
    expect(checkDocumentSize(DOC_MAX_BYTES)).toBe('critical');
  });
});
