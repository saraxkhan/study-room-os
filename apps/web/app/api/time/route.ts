import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Server clock for client offset estimation. Keep this as cheap as possible. */
export function GET() {
  return NextResponse.json(
    { now: Date.now() },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}
