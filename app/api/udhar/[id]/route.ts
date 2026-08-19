import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { deleteUdhar } from '@/lib/portfolio';

/** DELETE doubles as "mark received" — there's no separate collected
 * status, so removing the record IS how it's marked done. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const data = await deleteUdhar(params.id);
  return NextResponse.json({ data });
}
