import 'server-only';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { serverEnv } from '@/lib/env.server';

export type AiErrorCode =
  'not_configured' | 'model_not_found' | 'timeout' | 'validation' | 'provider_error';

export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
    public readonly userMessage: string,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

export class AiNotConfiguredError extends AiError {
  constructor(message = 'GEMINI_API_KEY is not configured') {
    super('not_configured', message, 'AI report generation is not configured on this server.');
    this.name = 'AiNotConfiguredError';
  }
}

export class AiModelNotFoundError extends AiError {
  constructor(model: string) {
    super(
      'model_not_found',
      `AI Model deprecated or not found (404): ${model}`,
      'AI model is unavailable or deprecated. Please check AI_MODEL configuration.',
    );
    this.name = 'AiModelNotFoundError';
  }
}

export class AiTimeoutError extends AiError {
  constructor(timeoutMs: number) {
    super(
      'timeout',
      `AI request timed out after ${timeoutMs}ms`,
      'AI generation timed out. Please try again.',
    );
    this.name = 'AiTimeoutError';
  }
}

export class AiValidationError extends AiError {
  constructor(detail: string) {
    super(
      'validation',
      `AI output failed schema validation: ${detail}`,
      'AI returned an unexpected response format. Please retry.',
    );
    this.name = 'AiValidationError';
  }
}

/** Strips leading/trailing markdown code fences (e.g., ```json ... ```). */
export function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  if (fenced && fenced[1] !== undefined) {
    return fenced[1].trim();
  }
  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

export type GenerateJsonOptions<T> = {
  system: string;
  user: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  model?: string;
  timeoutMs?: number;
};

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new AiTimeoutError(timeoutMs)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isModelNotFound(err: unknown): boolean {
  const obj = err as { status?: number; message?: string } | undefined;
  const msg = obj?.message?.toLowerCase() ?? '';
  return obj?.status === 404 || msg.includes('404') || msg.includes('not found');
}

function parseAndValidate<T>(
  rawText: string | undefined,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
): T {
  if (!rawText || !rawText.trim()) {
    throw new AiValidationError('Empty response from model');
  }
  const cleaned = stripJsonFences(rawText);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch (err) {
    throw new AiValidationError(err instanceof Error ? err.message : 'Invalid JSON');
  }

  const result = schema.safeParse(parsedJson);
  if (!result.success) {
    const issueMsg = result.error.issues
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
      .join('; ');
    throw new AiValidationError(issueMsg);
  }
  return result.data;
}

/**
 * Provider-agnostic strict-JSON LLM helper.
 * Default provider: Google Gemini via `@google/genai`.
 * Performs Zod validation with exactly one repair retry on parse/validation errors.
 */
export async function generateJson<T>(opts: GenerateJsonOptions<T>): Promise<T> {
  const apiKey = serverEnv.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AiNotConfiguredError();
  }

  const modelName = opts.model ?? serverEnv.AI_MODEL;
  const timeoutMs = opts.timeoutMs ?? 45_000;
  const ai = new GoogleGenAI({ apiKey });

  const callModel = async (repairError?: string): Promise<string | undefined> => {
    const contents = [
      opts.user,
      ...(repairError
        ? [
            `Your previous JSON response failed validation with this error:\n${repairError}\nReturn ONLY a valid JSON object matching the required schema.`,
          ]
        : []),
    ];

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction: opts.system,
            responseMimeType: 'application/json',
          },
        }),
        timeoutMs,
      );
      return response.text;
    } catch (err) {
      if (err instanceof AiError) throw err;
      if (isModelNotFound(err)) throw new AiModelNotFoundError(modelName);
      throw new AiError(
        'provider_error',
        err instanceof Error ? err.message : String(err),
        'AI provider request failed. Please try again.',
      );
    }
  };

  const firstText = await callModel();
  try {
    return parseAndValidate(firstText, opts.schema);
  } catch (err) {
    if (!(err instanceof AiValidationError)) throw err;
    const retryText = await callModel(err.message);
    return parseAndValidate(retryText, opts.schema);
  }
}

export const ChunkSummarySchema = z.object({
  summary: z.string().min(1),
  key_points: z.array(z.string()).default([]),
});
