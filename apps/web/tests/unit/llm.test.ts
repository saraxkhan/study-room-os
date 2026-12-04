import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod';

const { mockGenerateContent, mockServerEnv } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn(),
  mockServerEnv: {
    GEMINI_API_KEY: 'test-gemini-key' as string | undefined,
    AI_MODEL: 'gemini-2.5-flash',
  },
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent,
    },
  })),
}));

vi.mock('@/lib/env.server', () => ({
  serverEnv: mockServerEnv,
}));

vi.mock('server-only', () => ({}));

import {
  AiModelNotFoundError,
  AiNotConfiguredError,
  AiTimeoutError,
  AiValidationError,
  generateJson,
  stripJsonFences,
} from '@/lib/ai/llm';

const TestSchema = z.object({
  title: z.string().min(2),
  count: z.number().int(),
});

describe('stripJsonFences', () => {
  it('strips ```json fences cleanly', () => {
    expect(stripJsonFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripJsonFences('```\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripJsonFences('  {"a":1}  ')).toBe('{"a":1}');
  });
});

describe('generateJson', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockServerEnv.GEMINI_API_KEY = 'test-gemini-key';
    mockServerEnv.AI_MODEL = 'gemini-2.5-flash';
  });

  it('throws AiNotConfiguredError when GEMINI_API_KEY is missing', async () => {
    mockServerEnv.GEMINI_API_KEY = undefined;
    await expect(
      generateJson({ system: 'sys', user: 'usr', schema: TestSchema }),
    ).rejects.toBeInstanceOf(AiNotConfiguredError);
  });

  it('parses valid fenced JSON response', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: '```json\n{"title":"Hello","count":3}\n```',
    });

    const out = await generateJson({ system: 'sys', user: 'usr', schema: TestSchema });
    expect(out).toEqual({ title: 'Hello', count: 3 });
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  it('retries once with validation error and succeeds on repaired JSON', async () => {
    mockGenerateContent
      .mockResolvedValueOnce({ text: '{"title":"X","count":"bad"}' })
      .mockResolvedValueOnce({ text: '{"title":"Fixed","count":2}' });

    const out = await generateJson({ system: 'sys', user: 'usr', schema: TestSchema });
    expect(out).toEqual({ title: 'Fixed', count: 2 });
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    const secondCallArgs = mockGenerateContent.mock.calls[1]![0] as { contents: string[] };
    expect(secondCallArgs.contents.join('\n')).toContain('failed validation');
  });

  it('throws AiValidationError when retry also fails', async () => {
    mockGenerateContent
      .mockResolvedValueOnce({ text: 'not json' })
      .mockResolvedValueOnce({ text: '{"title":"a"}' });

    await expect(
      generateJson({ system: 'sys', user: 'usr', schema: TestSchema }),
    ).rejects.toBeInstanceOf(AiValidationError);
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
  });

  it('throws AiModelNotFoundError on 404 without retrying', async () => {
    mockGenerateContent.mockRejectedValueOnce({ status: 404, message: 'Model not found' });

    await expect(
      generateJson({ system: 'sys', user: 'usr', schema: TestSchema }),
    ).rejects.toBeInstanceOf(AiModelNotFoundError);
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  it('throws AiTimeoutError when provider exceeds timeoutMs', async () => {
    mockGenerateContent.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ text: '{"title":"ok","count":1}' }), 200),
        ),
    );

    await expect(
      generateJson({ system: 'sys', user: 'usr', schema: TestSchema, timeoutMs: 20 }),
    ).rejects.toBeInstanceOf(AiTimeoutError);
  });
});
