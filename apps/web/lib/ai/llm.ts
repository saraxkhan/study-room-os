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
  constructor(message = 'No AI LLM API key is configured') {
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

type ProviderChoice = 'gemini' | 'groq' | 'openai' | 'anthropic';

function resolveProvider(): ProviderChoice {
  const pref = serverEnv.AI_PROVIDER ?? 'gemini';
  if (pref === 'gemini' && serverEnv.GEMINI_API_KEY) return 'gemini';
  if (pref === 'groq' && serverEnv.GROQ_API_KEY) return 'groq';
  if (pref === 'openai' && serverEnv.OPENAI_API_KEY) return 'openai';
  if (pref === 'anthropic' && serverEnv.ANTHROPIC_API_KEY) return 'anthropic';

  // Fallback to any configured provider
  if (serverEnv.GEMINI_API_KEY) return 'gemini';
  if (serverEnv.GROQ_API_KEY) return 'groq';
  if (serverEnv.OPENAI_API_KEY) return 'openai';
  if (serverEnv.ANTHROPIC_API_KEY) return 'anthropic';

  throw new AiNotConfiguredError();
}

async function callOpenAiCompatible(
  url: string,
  apiKey: string,
  model: string,
  system: string,
  user: string,
  timeoutMs: number,
): Promise<string | undefined> {
  const res = await withTimeout(
    fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    }),
    timeoutMs,
  );
  if (res.status === 404) throw new AiModelNotFoundError(model);
  if (!res.ok) throw new Error(`Provider HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content;
}

async function callAnthropicRest(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  timeoutMs: number,
): Promise<string | undefined> {
  const res = await withTimeout(
    fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system,
        messages: [{ role: 'user', content: user }],
      }),
    }),
    timeoutMs,
  );
  if (res.status === 404) throw new AiModelNotFoundError(model);
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
  const data = (await res.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  return data.content?.find((c) => c.type === 'text')?.text;
}

/**
 * Provider-agnostic strict-JSON LLM helper.
 * Supports Gemini (default), plus optional Groq, OpenAI, and Anthropic REST if configured.
 * Performs Zod validation with exactly one repair retry on parse/validation errors.
 */
export async function generateJson<T>(opts: GenerateJsonOptions<T>): Promise<T> {
  const provider = resolveProvider();
  const timeoutMs = opts.timeoutMs ?? 45_000;

  const callModel = async (repairError?: string): Promise<string | undefined> => {
    const userMsg = repairError
      ? `${opts.user}\n\nYour previous JSON response failed validation with this error:\n${repairError}\nReturn ONLY a valid JSON object matching the required schema.`
      : opts.user;

    try {
      if (provider === 'gemini') {
        const modelName = opts.model ?? serverEnv.AI_MODEL;
        const ai = new GoogleGenAI({ apiKey: serverEnv.GEMINI_API_KEY! });
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: [userMsg],
            config: {
              systemInstruction: opts.system,
              responseMimeType: 'application/json',
            },
          }),
          timeoutMs,
        );
        return response.text;
      }

      if (provider === 'groq') {
        const modelName = opts.model ?? serverEnv.GROQ_LLM_MODEL ?? 'llama-3.3-70b-versatile';
        return await callOpenAiCompatible(
          'https://api.groq.com/openai/v1/chat/completions',
          serverEnv.GROQ_API_KEY!,
          modelName,
          opts.system,
          userMsg,
          timeoutMs,
        );
      }

      if (provider === 'openai') {
        const modelName = opts.model ?? 'gpt-4o-mini';
        return await callOpenAiCompatible(
          'https://api.openai.com/v1/chat/completions',
          serverEnv.OPENAI_API_KEY!,
          modelName,
          opts.system,
          userMsg,
          timeoutMs,
        );
      }

      const modelName = opts.model ?? 'claude-3-5-haiku-latest';
      return await callAnthropicRest(
        serverEnv.ANTHROPIC_API_KEY!,
        modelName,
        opts.system,
        userMsg,
        timeoutMs,
      );
    } catch (err) {
      if (err instanceof AiError) throw err;
      if (isModelNotFound(err)) throw new AiModelNotFoundError(opts.model ?? serverEnv.AI_MODEL);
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
