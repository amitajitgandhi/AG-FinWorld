import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { addDetail, getPortfolio } from '@/lib/portfolio';
import { DETAIL_CATEGORIES } from '@/lib/types';

export async function GET() {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const data = await getPortfolio();
  return NextResponse.json({ importantDetails: data.importantDetails || [] });
}

export async function POST(req: NextRequest) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { member, category, label, value, ifsc, branch, notes } = body;

  if (!member || typeof member !== 'string' || !member.trim()) {
    return NextResponse.json({ error: 'Person is required' }, { status: 400 });
  }
  if (!DETAIL_CATEGORIES.includes(category)) {
    return NextResponse.json({ error: 'Invalid category' }, { status: 400 });
  }
  if (!label || typeof label !== 'string') {
    return NextResponse.json({ error: 'Label is required' }, { status: 400 });
  }
  if (!value || typeof value !== 'string') {
    return NextResponse.json({ error: 'Value is required' }, { status: 400 });
  }

  const data = await addDetail({
    member: member.trim(),
    category,
    label,
    value,
    ifsc: ifsc || undefined,
    branch: branch || undefined,
    notes: notes || undefined,
  });

  return NextResponse.json({ data }, { status: 201 });
}
