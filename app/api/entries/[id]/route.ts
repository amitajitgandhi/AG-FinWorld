import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { updateEntry, deleteEntry, computeInsights } from '@/lib/portfolio';
import { ASSET_CATEGORIES, LIABILITY_CATEGORIES, MEMBERS } from '@/lib/types';

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if (body.member !== undefined) {
    if (!MEMBERS.includes(body.member)) {
      return NextResponse.json({ error: 'Invalid member' }, { status: 400 });
    }
    updates.member = body.member;
  }
  if (body.type !== undefined) {
    if (body.type !== 'asset' && body.type !== 'liability') {
      return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }
    updates.type = body.type;
  }
  if (body.category !== undefined) {
    const type = body.type ?? undefined;
    const validCategories = type === 'liability' ? LIABILITY_CATEGORIES : ASSET_CATEGORIES;
    if (!ASSET_CATEGORIES.includes(body.category) && !LIABILITY_CATEGORIES.includes(body.category)) {
      return NextResponse.json({ error: 'Invalid category' }, { status: 400 });
    }
    updates.category = body.category;
    void validCategories;
  }
  if (body.name !== undefined) updates.name = body.name;
  if (body.institution !== undefined) updates.institution = body.institution || undefined;
  if (body.currentValue !== undefined) {
    if (typeof body.currentValue !== 'number' || Number.isNaN(body.currentValue)) {
      return NextResponse.json({ error: 'currentValue must be a number' }, { status: 400 });
    }
    updates.currentValue = body.currentValue;
  }
  if (body.investedValue !== undefined) {
    updates.investedValue = typeof body.investedValue === 'number' ? body.investedValue : undefined;
  }
  if (body.interestRate !== undefined) {
    updates.interestRate = typeof body.interestRate === 'number' ? body.interestRate : undefined;
  }
  if (body.maturityDate !== undefined) updates.maturityDate = body.maturityDate || undefined;
  if (body.maturityAmount !== undefined) {
    updates.maturityAmount = typeof body.maturityAmount === 'number' ? body.maturityAmount : undefined;
  }
  if (body.investedDate !== undefined) updates.investedDate = body.investedDate || undefined;
  if (body.notes !== undefined) updates.notes = body.notes || undefined;
  if (body.status !== undefined) {
    if (body.status !== 'active' && body.status !== 'closed') {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }
    updates.status = body.status;
  }
  if (body.closedDate !== undefined) updates.closedDate = body.closedDate || undefined;
  if (body.xirr !== undefined) {
    updates.xirr = typeof body.xirr === 'number' ? body.xirr : undefined;
  }
  if (body.coupons !== undefined) {
    // Full array replace is simplest — the client sends the complete
    // coupons array (existing coupons plus any additions/patches).
    updates.coupons = Array.isArray(body.coupons) ? body.coupons : undefined;
  }
  if (body.weightGrams !== undefined) {
    updates.weightGrams = typeof body.weightGrams === 'number' ? body.weightGrams : undefined;
  }

  try {
    const data = await updateEntry(params.id, updates);
    return NextResponse.json({ data, insights: computeInsights(data) });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const data = await deleteEntry(params.id);
  return NextResponse.json({ data, insights: computeInsights(data) });
}
