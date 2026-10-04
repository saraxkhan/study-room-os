import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { decodeBytea, encodeBytea, parseDocumentName } from './persistence.js';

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
