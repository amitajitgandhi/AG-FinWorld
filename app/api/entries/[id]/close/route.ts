import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { readData, writeData } from '@/lib/github';
import { closeEntryAndTransferToBank, computeInsights } from '@/lib/portfolio';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { finalAmount, finalDate } = body;
  if (typeof finalAmount !== 'number' || Number.isNaN(finalAmount)) {
    return NextResponse.json({ error: 'finalAmount must be a number' }, { status: 400 });
  }
  if (!finalDate || typeof finalDate !== 'string') {
    return NextResponse.json({ error: 'finalDate is required' }, { status: 400 });
  }

  try {
    const data = await readData();
    const updated = closeEntryAndTransferToBank(data, params.id, finalAmount, finalDate);
    await writeData(updated);
    return NextResponse.json({ data: updated, insights: computeInsights(updated) });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
