import { NextResponse } from 'next/server';
import { getCapabilities } from '@/lib/env.server';

export const dynamic = 'force-dynamic';

/** Exposes non-secret feature availability booleans so UI degrades gracefully. */
export function GET() {
  return NextResponse.json(getCapabilities());
}
