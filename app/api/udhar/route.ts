import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { addUdhar, getPortfolio } from '@/lib/portfolio';

export async function GET() {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const data = await getPortfolio();
  return NextResponse.json({ udhar: data.udhar || [] });
}

export async function POST(req: NextRequest) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { name, amount, dueDate, notes } = body;

  if (!name || typeof name !== 'string' || !name.trim()) {
    return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  }
  if (typeof amount !== 'number' || Number.isNaN(amount) || amount <= 0) {
    return NextResponse.json({ error: 'Amount must be a positive number' }, { status: 400 });
  }

  const data = await addUdhar({
    name: name.trim(),
    amount,
    dueDate: dueDate || undefined,
    notes: notes || undefined,
  });

  return NextResponse.json({ data }, { status: 201 });
}
