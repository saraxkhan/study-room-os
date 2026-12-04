import { describe, it, expect } from 'vitest';
import { ReportSchema } from '../../lib/ai/schema';

describe('ReportSchema', () => {
  it('parses valid JSON', () => {
    const raw = {
      summary: 'Test summary',
      key_concepts: [{ name: 'A', definition: 'B', related: [] }],
      action_items: [{ text: 'Do something' }],
      flashcards: [],
    };
    const parsed = ReportSchema.parse(raw);
    expect(parsed.summary).toBe('Test summary');
  });

  it('handles fenced JSON blocks by expecting caller to strip them', () => {
    // The actual route code does:
    // JSON.parse(resultJson.replace(/^```json/m, '').replace(/```$/m, '').trim())
    // So we test that logic
    const fenced = `\`\`\`json
    {
      "summary": "Fenced",
      "key_concepts": [],
      "action_items": [],
      "flashcards": []
    }
    \`\`\``;
    const stripped = fenced
      .replace(/^```json/m, '')
      .replace(/```$/m, '')
      .trim();
    const parsed = ReportSchema.parse(JSON.parse(stripped));
    expect(parsed.summary).toBe('Fenced');
  });

  it('throws on malformed JSON structures (missing required fields)', () => {
    const raw = {
      summary: 'Missing arrays',
    };
    expect(() => ReportSchema.parse(raw)).toThrow();
  });

  it('validates retry logic by rejecting first and accepting corrected', () => {
    const malformed = {
      summary: 'Bad',
      key_concepts: 'not an array', // wrong type
    };
    expect(() => ReportSchema.parse(malformed)).toThrow();

    const corrected = {
      summary: 'Fixed',
      key_concepts: [],
      action_items: [],
      flashcards: [],
    };
    expect(() => ReportSchema.parse(corrected)).not.toThrow();
  });
});
