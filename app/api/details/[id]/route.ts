import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { updateDetail, deleteDetail } from '@/lib/portfolio';
import { DETAIL_CATEGORIES } from '@/lib/types';

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if (body.member !== undefined) {
    if (typeof body.member !== 'string' || !body.member.trim()) {
      return NextResponse.json({ error: 'Person is required' }, { status: 400 });
    }
    updates.member = body.member.trim();
  }
  if (body.category !== undefined) {
    if (!DETAIL_CATEGORIES.includes(body.category)) {
      return NextResponse.json({ error: 'Invalid category' }, { status: 400 });
    }
    updates.category = body.category;
  }
  if (body.label !== undefined) updates.label = body.label;
  if (body.value !== undefined) updates.value = body.value;
  if (body.ifsc !== undefined) updates.ifsc = body.ifsc || undefined;
  if (body.branch !== undefined) updates.branch = body.branch || undefined;
  if (body.notes !== undefined) updates.notes = body.notes || undefined;

  try {
    const data = await updateDetail(params.id, updates);
    return NextResponse.json({ data });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const data = await deleteDetail(params.id);
  return NextResponse.json({ data });
}
