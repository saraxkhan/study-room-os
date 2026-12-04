import 'server-only';
import { NextResponse } from 'next/server';
import { z, type ZodTypeAny } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (msg = 'Bad request') => new HttpError(400, msg);
export const unauthorized = (msg = 'Not signed in') => new HttpError(401, msg);
export const forbidden = (msg = 'Forbidden') => new HttpError(403, msg);
export const notFound = (msg = 'Not found') => new HttpError(404, msg);
export const tooMany = (msg = 'Too many requests, slow down') => new HttpError(429, msg);
export const unavailable = (msg = 'Service unavailable') => new HttpError(503, msg);

/** Parse and validate a JSON body with Zod. */
export async function parseJson<S extends ZodTypeAny>(
  req: Request,
  schema: S,
): Promise<z.infer<S>> {
  let body: unknown;
  try {
    const text = await req.text();
    body = text ? JSON.parse(text) : {};
  } catch {
    throw badRequest('Invalid JSON body');
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw badRequest(
      first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'Invalid body',
    );
  }
  return parsed.data;
}

export const uuid = z.string().uuid();

/**
 * Wrap a route handler so thrown HttpErrors become `{ error }` JSON with the
 * right status, and anything unexpected becomes a generic 500 (never leaking
 * internals to the client).
 */
export function route<Ctx>(fn: (req: Request, ctx: Ctx) => Promise<Response>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      console.error('[api] unhandled error', err);
      return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
    }
  };
}
