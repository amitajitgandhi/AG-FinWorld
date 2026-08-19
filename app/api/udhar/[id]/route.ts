import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { deleteUdhar, updateUdhar } from '@/lib/portfolio';

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }
    updates.name = body.name.trim();
  }
  if (body.amount !== undefined) {
    if (typeof body.amount !== 'number' || Number.isNaN(body.amount) || body.amount <= 0) {
      return NextResponse.json({ error: 'Amount must be a positive number' }, { status: 400 });
    }
    updates.amount = body.amount;
  }
  if (body.dueDate !== undefined) updates.dueDate = body.dueDate || undefined;
  if (body.notes !== undefined) updates.notes = body.notes || undefined;

  try {
    const data = await updateUdhar(params.id, updates);
    return NextResponse.json({ data });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}

/** DELETE doubles as "mark received" — there's no separate collected
 * status, so removing the record IS how it's marked done. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const data = await deleteUdhar(params.id);
  return NextResponse.json({ data });
}
